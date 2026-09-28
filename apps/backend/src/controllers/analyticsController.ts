import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Session } from '../models/Session';
import { CodingActivity, ActivitySourceType, ActivityType } from '../models/CodingActivity';
import { EntitlementService } from '../services/entitlementService';
export async function getUnifiedAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.userId as string;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);

    const { source, startDate, endDate } = req.query;

    let filterSource: string | undefined = undefined;
    if (source && typeof source === 'string') {
      const upperSource = source.toUpperCase();
      if (upperSource !== 'ALL') {
        if (Object.values(ActivitySourceType).includes(upperSource as ActivitySourceType) || upperSource === 'VSCODE') {
           filterSource = upperSource === 'VSCODE' ? ActivitySourceType.VS_CODE : upperSource;
        } else {
          return res.status(400).json({ success: false, error: { message: 'Invalid source' } });
        }
      }
    }

    let startD: Date;
    let endD: Date;

    if (startDate) {
      startD = new Date(startDate as string);
      if (isNaN(startD.getTime())) {
        return res.status(400).json({ success: false, error: { message: 'Invalid startDate' } });
      }
    } else {
      startD = new Date();
      startD.setUTCHours(0, 0, 0, 0);
    }

    // Enforce history limit based on entitlement

    const historyLimitDays = await EntitlementService.getHistoryDays(userId);
    if (historyLimitDays !== null) {
      const maxStart = new Date();
      maxStart.setUTCDate(maxStart.getUTCDate() - historyLimitDays);
      maxStart.setUTCHours(0, 0, 0, 0);
      if (startD < maxStart) {
        startD = maxStart;
      }
    }
    if (endDate) {
      endD = new Date(endDate as string);
      if (isNaN(endD.getTime())) {
        return res.status(400).json({ success: false, error: { message: 'Invalid endDate' } });
      }
      endD.setUTCHours(23, 59, 59, 999);
    } else {
      endD = new Date();
      endD.setUTCHours(23, 59, 59, 999);
    }

    if (startD > endD) {
      return res.status(400).json({ success: false, error: { message: 'startDate cannot be after endDate' } });
    }

    const diffDays = (endD.getTime() - startD.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > 366) {
      return res.status(400).json({ success: false, error: { message: 'Date range cannot exceed 366 days' } });
    }

    const sessionMatchStage = {
      $match: {
        userId: userObjectId,
        startTime: { $gte: startD, $lte: endD }
      }
    };

    const activityMatchStage = {
      $match: {
        userId: userObjectId,
        startedAt: { $gte: startD, $lte: endD },
        ...(filterSource ? { source: filterSource } : {})
      }
    };

    // Parallel fetch
    const [
      sessions,
      activities,
      sessionDailyAgg,
      activityDailyAgg,
      sessionLanguageAgg,
      activityLanguageAgg,
      sessionProjectAgg,
      activityProjectAgg
    ] = await Promise.all([
      filterSource === ActivitySourceType.GITHUB ? Promise.resolve([]) : Session.find(sessionMatchStage.$match),
      CodingActivity.find(activityMatchStage.$match),
      
      filterSource === ActivitySourceType.GITHUB ? Promise.resolve([]) : Session.aggregate([
        sessionMatchStage,
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime' } },
            codingSeconds: { $sum: '$durationSeconds' },
            sessions: { $sum: 1 }
          }
        }
      ]),
      CodingActivity.aggregate([
        activityMatchStage,
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$startedAt' } },
            activities: { $sum: 1 },
            githubCommits: {
              $sum: { $cond: [{ $and: [{ $eq: ['$source', ActivitySourceType.GITHUB] }, { $eq: ['$activityType', ActivityType.COMMIT] }] }, 1, 0] }
            }
          }
        }
      ]),

      filterSource === ActivitySourceType.GITHUB ? Promise.resolve([]) : Session.aggregate([
        sessionMatchStage,
        {
          $group: {
            _id: { $ifNull: ['$language', 'Unknown'] },
            codingSeconds: { $sum: '$durationSeconds' },
            sessions: { $sum: 1 }
          }
        }
      ]),
      CodingActivity.aggregate([
        activityMatchStage,
        {
          $group: {
            _id: { $ifNull: ['$language', 'Unknown'] },
            activities: { $sum: 1 }
          }
        }
      ]),

      filterSource === ActivitySourceType.GITHUB ? Promise.resolve([]) : Session.aggregate([
        sessionMatchStage,
        {
          $group: {
            _id: { $ifNull: ['$projectName', 'Unknown'] },
            codingSeconds: { $sum: '$durationSeconds' },
            sessions: { $sum: 1 }
          }
        }
      ]),
      CodingActivity.aggregate([
        activityMatchStage,
        {
          $group: {
            _id: { $ifNull: ['$projectName', 'Unknown'] },
            activities: { $sum: 1 }
          }
        }
      ])
    ]);

    let totalSessions = 0;
    let codingTimeSeconds = 0;
    sessions.forEach(s => {
      totalSessions++;
      codingTimeSeconds += s.durationSeconds;
    });

    let totalActivities = activities.length + sessions.length;
    let githubCommits = activities.filter(a => a.source === ActivitySourceType.GITHUB && a.activityType === ActivityType.COMMIT).length;

    let averageSessionSeconds = totalSessions > 0 ? Math.floor(codingTimeSeconds / totalSessions) : 0;

    // Source stats
    const activityBySourceMap = new Map<string, number>();
    activities.forEach(a => {
      activityBySourceMap.set(a.source, (activityBySourceMap.get(a.source) || 0) + 1);
    });
    if (filterSource !== ActivitySourceType.GITHUB && sessions.length > 0) {
       const existing = activityBySourceMap.get(ActivitySourceType.VS_CODE) || 0;
       activityBySourceMap.set(ActivitySourceType.VS_CODE, existing + sessions.length);
    }
    const activityBySource = Array.from(activityBySourceMap.entries()).map(([source, count]) => ({ source, count }));

    // Merge Daily
    const dailyMap = new Map<string, { date: string; totalActivities: number; githubCommits: number; codingTimeSeconds: number }>();
    
    sessionDailyAgg.forEach(s => {
      dailyMap.set(s._id, { date: s._id, totalActivities: s.sessions, githubCommits: 0, codingTimeSeconds: s.codingSeconds });
    });
    activityDailyAgg.forEach(a => {
      const existing = dailyMap.get(a._id) || { date: a._id, totalActivities: 0, githubCommits: 0, codingTimeSeconds: 0 };
      existing.totalActivities += a.activities;
      existing.githubCommits += a.githubCommits;
      dailyMap.set(a._id, existing);
    });

    const dailyActivity = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const codingDays = dailyMap.size;

    // Highlights
    let mostActiveDay: { date: string; codingTimeSeconds: number; activityCount: number } | null = null;
    let maxMetric = -1;

    dailyActivity.forEach(d => {
      if (filterSource === ActivitySourceType.GITHUB) {
        if (d.totalActivities > maxMetric) {
          maxMetric = d.totalActivities;
          mostActiveDay = { date: d.date, codingTimeSeconds: 0, activityCount: d.totalActivities };
        }
      } else {
        if (d.codingTimeSeconds > maxMetric) {
          maxMetric = d.codingTimeSeconds;
          mostActiveDay = { date: d.date, codingTimeSeconds: d.codingTimeSeconds, activityCount: d.totalActivities };
        } else if (d.codingTimeSeconds === 0 && maxMetric === 0 && d.totalActivities > (mostActiveDay?.activityCount || 0)) {
           // Fallback to activity count if no coding time exists at all
           mostActiveDay = { date: d.date, codingTimeSeconds: 0, activityCount: d.totalActivities };
        }
      }
    });

    // Language merge
    const languageMap = new Map<string, { language: string; codingTimeSeconds: number; activityCount: number }>();
    sessionLanguageAgg.forEach(s => {
      if (s._id !== 'Unknown') {
        languageMap.set(s._id, { language: s._id, codingTimeSeconds: s.codingSeconds, activityCount: s.sessions });
      }
    });
    activityLanguageAgg.forEach(a => {
      if (a._id !== 'Unknown') {
        const existing = languageMap.get(a._id) || { language: a._id, codingTimeSeconds: 0, activityCount: 0 };
        existing.activityCount += a.activities;
        languageMap.set(a._id, existing);
      }
    });
    const activityByLanguage = Array.from(languageMap.values()).sort((a, b) => {
       if (filterSource === ActivitySourceType.GITHUB) return b.activityCount - a.activityCount;
       return b.codingTimeSeconds - a.codingTimeSeconds || b.activityCount - a.activityCount;
    });
    const topLanguage = activityByLanguage.length > 0 ? { language: activityByLanguage[0].language, codingTimeSeconds: activityByLanguage[0].codingTimeSeconds, activityCount: activityByLanguage[0].activityCount } : null;

    // Project merge
    const projectMap = new Map<string, { project: string; codingTimeSeconds: number; activityCount: number }>();
    sessionProjectAgg.forEach(s => {
      if (s._id !== 'Unknown') {
        projectMap.set(s._id, { project: s._id, codingTimeSeconds: s.codingSeconds, activityCount: s.sessions });
      }
    });
    activityProjectAgg.forEach(a => {
      if (a._id !== 'Unknown') {
        const existing = projectMap.get(a._id) || { project: a._id, codingTimeSeconds: 0, activityCount: 0 };
        existing.activityCount += a.activities;
        projectMap.set(a._id, existing);
      }
    });
    const activityByProject = Array.from(projectMap.values()).sort((a, b) => {
       if (filterSource === ActivitySourceType.GITHUB) return b.activityCount - a.activityCount;
       return b.codingTimeSeconds - a.codingTimeSeconds || b.activityCount - a.activityCount;
    });
    const topProject = activityByProject.length > 0 ? { project: activityByProject[0].project, codingTimeSeconds: activityByProject[0].codingTimeSeconds, activityCount: activityByProject[0].activityCount } : null;

    res.json({
      success: true,
      data: {
        summary: {
          totalActivities,
          codingTimeSeconds,
          totalSessions,
          codingDays,
          githubCommits,
          averageSessionSeconds
        },
        dailyActivity,
        activityBySource,
        activityByLanguage,
        activityByProject,
        highlights: {
          mostActiveDay,
          topLanguage,
          topProject
        }
      }
    });
  } catch (error) {
    next(error);
  }
}

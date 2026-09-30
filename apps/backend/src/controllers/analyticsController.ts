import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Session } from '../models/Session';
import { CodingActivity, ActivitySourceType, ActivityType } from '../models/CodingActivity';
import { EntitlementService } from '../services/entitlementService';
import { User } from '../models/User';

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

    // Fetch user for strict streak mode preference
    const userDoc = await User.findById(userObjectId).lean();
    const strictStreakMode = userDoc?.preferences?.strictStreakMode ?? false;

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
      filterSource === ActivitySourceType.GITHUB || filterSource === ActivitySourceType.LEETCODE ? Promise.resolve([]) : Session.find(sessionMatchStage.$match).sort({ startTime: 1 }).lean(),
      CodingActivity.find(activityMatchStage.$match).lean(),
      
      filterSource === ActivitySourceType.GITHUB || filterSource === ActivitySourceType.LEETCODE ? Promise.resolve([]) : Session.aggregate([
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
            },
            leetcodeProblems: {
              $sum: { $cond: [{ $eq: ['$source', ActivitySourceType.LEETCODE] }, 1, 0] }
            }
          }
        }
      ]),

      filterSource === ActivitySourceType.GITHUB || filterSource === ActivitySourceType.LEETCODE ? Promise.resolve([]) : Session.aggregate([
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

      filterSource === ActivitySourceType.GITHUB || filterSource === ActivitySourceType.LEETCODE ? Promise.resolve([]) : Session.aggregate([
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

    let totalSessions = sessions.length;
    let codingTimeSeconds = 0;
    sessions.forEach(s => {
      codingTimeSeconds += s.durationSeconds;
    });

    let totalActivities = activities.length + sessions.length;
    let githubCommits = activities.filter(a => a.source === ActivitySourceType.GITHUB && a.activityType === ActivityType.COMMIT).length;
    let leetcodeProblems = activities.filter(a => a.source === ActivitySourceType.LEETCODE).length;

    let averageSessionSeconds = totalSessions > 0 ? Math.floor(codingTimeSeconds / totalSessions) : 0;

    // Source stats
    const activityBySourceMap = new Map<string, number>();
    activities.forEach(a => {
      activityBySourceMap.set(a.source, (activityBySourceMap.get(a.source) || 0) + 1);
    });
    if (filterSource !== ActivitySourceType.GITHUB && filterSource !== ActivitySourceType.LEETCODE && sessions.length > 0) {
       const existing = activityBySourceMap.get(ActivitySourceType.VS_CODE) || 0;
       activityBySourceMap.set(ActivitySourceType.VS_CODE, existing + sessions.length);
    }
    const activityBySource = Array.from(activityBySourceMap.entries()).map(([source, count]) => ({ source, count }));

    const sourceSummary = {
      vscode: { codingSeconds: codingTimeSeconds, sessionCount: totalSessions },
      github: { activityCount: activities.filter(a => a.source === ActivitySourceType.GITHUB).length },
      leetcode: { activityCount: activities.filter(a => a.source === ActivitySourceType.LEETCODE).length }
    };

    // Prepare continuous daily map
    const dailyMap = new Map<string, { date: string; totalActivities: number; githubCommits: number; leetcodeProblems: number; codingTimeSeconds: number; vscodeSessions: number }>();
    let totalDays = 0;
    let startIterator = new Date(startD);
    while (startIterator <= endD) {
       const dateStr = startIterator.toISOString().split('T')[0];
       dailyMap.set(dateStr, { date: dateStr, totalActivities: 0, githubCommits: 0, leetcodeProblems: 0, codingTimeSeconds: 0, vscodeSessions: 0 });
       startIterator.setUTCDate(startIterator.getUTCDate() + 1);
       totalDays++;
    }

    // Merge Daily
    sessionDailyAgg.forEach(s => {
      if (dailyMap.has(s._id)) {
        const existing = dailyMap.get(s._id)!;
        existing.totalActivities += s.sessions;
        existing.vscodeSessions += s.sessions;
        existing.codingTimeSeconds += s.codingSeconds;
      }
    });
    activityDailyAgg.forEach(a => {
      if (dailyMap.has(a._id)) {
        const existing = dailyMap.get(a._id)!;
        existing.totalActivities += a.activities;
        existing.githubCommits += a.githubCommits || 0;
        existing.leetcodeProblems += a.leetcodeProblems || 0;
      }
    });

    const dailyActivity = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Consistency Metrics
    let activeDaysCount = 0;
    let codingDaysCount = 0;
    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;

    dailyActivity.forEach(d => {
      const isCodingDay = strictStreakMode ? d.codingTimeSeconds >= 1800 : d.vscodeSessions > 0;
      if (d.vscodeSessions > 0 || d.githubCommits > 0 || d.leetcodeProblems > 0) {
        activeDaysCount++;
      }
      if (d.vscodeSessions > 0) {
        codingDaysCount++;
      }

      if (isCodingDay) {
        tempStreak++;
        longestStreak = Math.max(longestStreak, tempStreak);
      } else {
        tempStreak = 0;
      }
    });
    
    // For current streak, check backwards from the end of dailyActivity
    for (let i = dailyActivity.length - 1; i >= 0; i--) {
       const d = dailyActivity[i];
       const isCodingDay = strictStreakMode ? d.codingTimeSeconds >= 1800 : d.vscodeSessions > 0;
       if (isCodingDay) {
          currentStreak++;
       } else if (i !== dailyActivity.length - 1) { 
          // allow breaking streak on the last day if it hasn't ended yet? Standard is simple sequence backwards.
          break;
       } else {
          // If the last day is missing, but maybe it's today and they haven't coded yet. 
          // The request is "ending at the latest relevant date". If the last day has 0, streak is 0.
          break;
       }
    }

    const activeDayPercentage = totalDays > 0 ? (activeDaysCount / totalDays) * 100 : 0;
    const averageCodingSecondsPerCodingDay = codingDaysCount > 0 ? Math.floor(codingTimeSeconds / codingDaysCount) : 0;

    // Highlights
    let mostActiveDay: { date: string; codingTimeSeconds: number; activityCount: number } | null = null;
    let maxMetric = -1;

    dailyActivity.forEach(d => {
      if (filterSource === ActivitySourceType.GITHUB || filterSource === ActivitySourceType.LEETCODE) {
        if (d.totalActivities > maxMetric) {
          maxMetric = d.totalActivities;
          mostActiveDay = { date: d.date, codingTimeSeconds: 0, activityCount: d.totalActivities };
        }
      } else {
        if (d.codingTimeSeconds > maxMetric) {
          maxMetric = d.codingTimeSeconds;
          mostActiveDay = { date: d.date, codingTimeSeconds: d.codingTimeSeconds, activityCount: d.totalActivities };
        } else if (d.codingTimeSeconds === 0 && maxMetric === 0 && d.totalActivities > (mostActiveDay?.activityCount || 0)) {
           mostActiveDay = { date: d.date, codingTimeSeconds: 0, activityCount: d.totalActivities };
        }
      }
    });

    // Language merge
    const languageMap = new Map<string, { language: string; codingSeconds: number; sessionCount: number; codingTimeSeconds: number; activityCount: number }>();
    sessionLanguageAgg.forEach(s => {
      if (s._id !== 'Unknown') {
        languageMap.set(s._id, { language: s._id, codingSeconds: s.codingSeconds, sessionCount: s.sessions, codingTimeSeconds: s.codingSeconds, activityCount: s.sessions });
      }
    });
    // According to requirements: "VS Code Coding by Language: Language, Coding Time, session count. Only use Session duration for this chart."
    // But backward compatibility requires `activityByLanguage`.
    activityLanguageAgg.forEach(a => {
      if (a._id !== 'Unknown') {
        const existing = languageMap.get(a._id) || { language: a._id, codingSeconds: 0, sessionCount: 0, codingTimeSeconds: 0, activityCount: 0 };
        existing.activityCount += a.activities;
        languageMap.set(a._id, existing);
      }
    });
    const languages = Array.from(languageMap.values()).map(l => ({ language: l.language, codingSeconds: l.codingSeconds, sessionCount: l.sessionCount }));
    const activityByLanguage = Array.from(languageMap.values()).sort((a, b) => {
       if (filterSource === ActivitySourceType.GITHUB || filterSource === ActivitySourceType.LEETCODE) return b.activityCount - a.activityCount;
       return b.codingTimeSeconds - a.codingTimeSeconds || b.activityCount - a.activityCount;
    });
    const topLanguage = activityByLanguage.length > 0 ? { language: activityByLanguage[0].language, codingTimeSeconds: activityByLanguage[0].codingTimeSeconds, activityCount: activityByLanguage[0].activityCount } : null;

    // Project merge
    const projectMap = new Map<string, { project: string; projectName: string; vscodeCodingSeconds: number; vscodeSessionCount: number; githubActivityCount: number; codingTimeSeconds: number; activityCount: number }>();
    sessionProjectAgg.forEach(s => {
      if (s._id !== 'Unknown') {
        projectMap.set(s._id, { project: s._id, projectName: s._id, vscodeCodingSeconds: s.codingSeconds, vscodeSessionCount: s.sessions, githubActivityCount: 0, codingTimeSeconds: s.codingSeconds, activityCount: s.sessions });
      }
    });
    activityProjectAgg.forEach(a => {
      if (a._id !== 'Unknown') {
        const existing = projectMap.get(a._id) || { project: a._id, projectName: a._id, vscodeCodingSeconds: 0, vscodeSessionCount: 0, githubActivityCount: 0, codingTimeSeconds: 0, activityCount: 0 };
        existing.activityCount += a.activities;
        // Assuming activityProjectAgg is for GitHub/Leetcode. We count githubActivityCount roughly as all activities since we didn't split by source in grouping.
        // To be perfectly accurate, we should group by source and project. 
        // We'll use the activities array directly to populate githubActivityCount
      }
    });

    activities.forEach(a => {
       if (a.projectName && a.projectName !== 'Unknown') {
          const existing = projectMap.get(a.projectName) || { project: a.projectName, projectName: a.projectName, vscodeCodingSeconds: 0, vscodeSessionCount: 0, githubActivityCount: 0, codingTimeSeconds: 0, activityCount: 0 };
          if (a.source === ActivitySourceType.GITHUB) existing.githubActivityCount++;
          projectMap.set(a.projectName, existing);
       }
    });

    const projects = Array.from(projectMap.values()).map(p => ({ projectName: p.projectName, vscodeCodingSeconds: p.vscodeCodingSeconds, vscodeSessionCount: p.vscodeSessionCount, githubActivityCount: p.githubActivityCount }));
    const activityByProject = Array.from(projectMap.values()).sort((a, b) => {
       if (filterSource === ActivitySourceType.GITHUB || filterSource === ActivitySourceType.LEETCODE) return b.activityCount - a.activityCount;
       return b.codingTimeSeconds - a.codingTimeSeconds || b.activityCount - a.activityCount;
    });
    const topProject = activityByProject.length > 0 ? { project: activityByProject[0].project, codingTimeSeconds: activityByProject[0].codingTimeSeconds, activityCount: activityByProject[0].activityCount } : null;

    // Build insights
    const insights: string[] = [];
    if (codingDaysCount > 0) {
       const avgMins = Math.floor(averageSessionSeconds / 60);
       insights.push(`Your average VS Code coding session was ${avgMins} minutes.`);
    }
    if (totalDays > 0) {
       insights.push(`You coded on ${codingDaysCount} of the last ${totalDays} days.`);
    }
    if (topLanguage && topLanguage.codingTimeSeconds > 0) {
       insights.push(`${topLanguage.language} accounted for the most VS Code coding time.`);
    }
    if (leetcodeProblems > 0) {
       insights.push(`You solved ${leetcodeProblems} LeetCode problems during this period.`);
    }
    if (githubCommits > 0) {
       insights.push(`You made ${githubCommits} GitHub commits during this period.`);
    }
    if (longestStreak > 0) {
       insights.push(`Your longest VS Code coding streak was ${longestStreak} days.`);
    }

    // New format arrays
    const dailyCodingTime = dailyActivity.map(d => ({ date: d.date, codingSeconds: d.codingTimeSeconds }));
    const dailySourceActivity = dailyActivity.map(d => ({ date: d.date, vscodeSessions: d.vscodeSessions, githubActivities: d.githubCommits, leetcodeActivities: d.leetcodeProblems }));

    res.json({
      success: true,
      data: {
        // Backwards compatibility summary + new fields
        summary: {
          totalActivities,
          codingTimeSeconds,
          totalSessions,
          codingDays: codingDaysCount,
          githubCommits,
          averageSessionSeconds,
          
          sessionCount: totalSessions,
          activeDays: activeDaysCount,
          activeDayPercentage,
          averageCodingSecondsPerCodingDay,
          currentStreak,
          longestStreak
        },
        dailyActivity,
        activityBySource,
        activityByLanguage,
        activityByProject,
        highlights: {
          mostActiveDay,
          topLanguage,
          topProject
        },
        
        // New structure fields
        dailyCodingTime,
        dailySourceActivity,
        languages,
        projects,
        sourceSummary,
        insights
      }
    });
  } catch (error) {
    next(error);
  }
}

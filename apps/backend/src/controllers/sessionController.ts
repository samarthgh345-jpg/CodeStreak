import { Request, Response, NextFunction } from 'express';
import { Session } from '../models/Session';
import { User } from '../models/User';
import { createSessionSchema } from '../validators/sessionValidator';
import { ZodError } from 'zod';
import mongoose from 'mongoose';

export async function createSession(req: Request, res: Response, next: NextFunction) {
  try {
    const validatedData = createSessionSchema.parse(req.body);

    const userId = req.user?.userId;

    // Check for duplicate sessionId
    const existingSession = await Session.findOne({ sessionId: validatedData.sessionId, userId });
    if (existingSession) {
      return res.status(200).json({
        success: true,
        data: existingSession,
        message: 'Session already exists (idempotent)',
      });
    }

    const session = await Session.create({
      userId,
      sessionId: validatedData.sessionId,
      startTime: new Date(validatedData.startTime),
      endTime: new Date(validatedData.endTime),
      durationSeconds: validatedData.durationSeconds,
      projectName: validatedData.projectName,
      workspaceName: validatedData.workspaceName,
      language: validatedData.language,
      languages: validatedData.languages || [],
    });

    return res.status(201).json({
      success: true,
      data: session,
    });
  } catch (error: any) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation error',
          details: error.errors,
        },
      });
    }
    return next(error);
  }
}

export async function getSessions(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;

    const userId = req.user?.userId;

    const [sessions, total] = await Promise.all([
      Session.find({ userId }).sort({ startTime: -1 }).skip(skip).limit(limit),
      Session.countDocuments({ userId }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        sessions,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getSessionById(req: Request, res: Response, next: NextFunction) {
  try {
    const { sessionId } = req.params;
    const userId = req.user?.userId;
    const session = await Session.findOne({ sessionId, userId });

    if (!session) {
      return res.status(404).json({
        success: false,
        error: {
          message: `Session with ID '${sessionId}' not found`,
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: session,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getStats(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);

    // 1. Total sessions & Total coding time
    const totalsAggregation = await Session.aggregate([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: null,
          totalSessions: { $sum: 1 },
          totalDurationSeconds: { $sum: '$durationSeconds' }
        }
      }
    ]);

    const totalSessions = totalsAggregation[0]?.totalSessions || 0;
    const totalDurationSeconds = totalsAggregation[0]?.totalDurationSeconds || 0;

    // 2. Time by project
    const timeByProjectAggregation = await Session.aggregate([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: { $ifNull: ['$projectName', 'Unknown'] },
          durationSeconds: { $sum: '$durationSeconds' }
        }
      },
      { $sort: { durationSeconds: -1 } }
    ]);

    const timeByProject = timeByProjectAggregation.map(item => ({
      projectName: item._id === '' ? 'Unknown' : item._id,
      durationSeconds: item.durationSeconds
    }));

    // 3. Time by language
    const timeByLanguageAggregation = await Session.aggregate([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: { $ifNull: ['$language', 'Unknown'] },
          durationSeconds: { $sum: '$durationSeconds' }
        }
      },
      { $sort: { durationSeconds: -1 } }
    ]);

    const timeByLanguage = timeByLanguageAggregation.map(item => ({
      language: item._id === '' ? 'Unknown' : item._id,
      durationSeconds: item.durationSeconds
    }));

    // 4. Daily coding time
    const dailyActivityAggregation = await Session.aggregate([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime' } },
          durationSeconds: { $sum: '$durationSeconds' }
        }
      },
      { $sort: { _id: 1 } } // Sort chronologically ascending
    ]);

    const dailyActivity = dailyActivityAggregation.map(item => ({
      date: item._id,
      durationSeconds: item.durationSeconds
    }));

    return res.status(200).json({
      success: true,
      data: {
        totalSessions,
        totalDurationSeconds,
        timeByProject,
        timeByLanguage,
        dailyActivity
      }
    });

  } catch (error) {
    return next(error);
  }
}

export async function getStreak(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const user = await User.findById(userId);
    const strictMode = user?.preferences?.strictStreakMode ?? false;

    const pipeline: any[] = [
      { $match: { userId: userObjectId } }
    ];

    if (strictMode) {
      pipeline.push({
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime' } },
          totalDuration: { $sum: '$durationSeconds' }
        }
      });
      pipeline.push({
        $match: { totalDuration: { $gte: 1800 } }
      });
    } else {
      pipeline.push({
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime' } }
        }
      });
    }

    pipeline.push({ $sort: { _id: 1 } });

    const datesAggregation = await Session.aggregate(pipeline);

    const rawDates = datesAggregation.map(item => item._id as string);
    // Explicitly guarantee unique dates even if aggregation returns duplicates
    const dates = Array.from(new Set(rawDates));

    if (dates.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          currentStreak: 0,
          longestStreak: 0,
          codingDays: 0,
          lastCodingDate: null
        }
      });
    }

    let longestStreak = 0;
    let tempStreak = 0;
    let prevDate: Date | null = null;

    for (const dateStr of dates) {
      const currDate = new Date(dateStr);
      if (!prevDate) {
        tempStreak = 1;
      } else {
        const diffTime = currDate.getTime() - prevDate.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          tempStreak += 1;
        } else if (diffDays > 1) {
          tempStreak = 1;
        }
      }
      if (tempStreak > longestStreak) {
        longestStreak = tempStreak;
      }
      prevDate = currDate;
    }

    // current streak
    let currentStreak = 0;
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const yesterday = new Date(now);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    const lastDateStr = dates[dates.length - 1];

    if (lastDateStr === todayStr || lastDateStr === yesterdayStr) {
      currentStreak = 1;
      let prevD = new Date(lastDateStr);
      for (let i = dates.length - 2; i >= 0; i--) {
        const d = new Date(dates[i]);
        const diffTime = prevD.getTime() - d.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          currentStreak += 1;
          prevD = d;
        } else {
          break;
        }
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        currentStreak,
        longestStreak,
        codingDays: dates.length,
        lastCodingDate: lastDateStr
      }
    });

  } catch (error) {
    return next(error);
  }
}

export async function getInsights(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);

    let startD: Date;
    let endD: Date;

    const { startDate, endDate } = req.query;

    if (startDate) {
      startD = new Date(startDate as string);
      if (isNaN(startD.getTime())) {
        return res.status(400).json({ success: false, error: { message: 'Invalid startDate' } });
      }
    } else {
      startD = new Date();
      startD.setUTCDate(startD.getUTCDate() - 30);
      startD.setUTCHours(0, 0, 0, 0);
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

    const matchStage = {
      $match: {
        userId: userObjectId,
        startTime: { $gte: startD, $lte: endD }
      }
    };

    const dailyAggregation = await Session.aggregate([
      matchStage,
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$startTime' } },
          codingSeconds: { $sum: '$durationSeconds' },
          sessions: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    let totalCodingSeconds = 0;
    let totalSessions = 0;
    let mostActiveDay: { date: string; codingSeconds: number } | null = null;
    let maxDaySec = -1;

    const dailyActivity = dailyAggregation.map(item => {
      totalCodingSeconds += item.codingSeconds;
      totalSessions += item.sessions;
      if (item.codingSeconds > maxDaySec || (item.codingSeconds === maxDaySec && item._id > (mostActiveDay?.date || ''))) {
        maxDaySec = item.codingSeconds;
        mostActiveDay = { date: item._id as string, codingSeconds: item.codingSeconds };
      }
      return {
        date: item._id as string,
        codingSeconds: item.codingSeconds,
        sessions: item.sessions
      };
    });

    const codingDays = dailyActivity.length;
    const averageSessionSeconds = totalSessions > 0 ? Math.floor(totalCodingSeconds / totalSessions) : 0;

    const languageAggregation = await Session.aggregate([
      matchStage,
      {
        $group: {
          _id: { $ifNull: ['$language', 'Unknown'] },
          codingSeconds: { $sum: '$durationSeconds' },
          sessions: { $sum: 1 }
        }
      },
      { $sort: { codingSeconds: -1, _id: -1 } }
    ]);

    const byLanguage = languageAggregation.map(item => ({
      language: item._id === '' ? 'Unknown' : item._id as string,
      codingSeconds: item.codingSeconds,
      sessions: item.sessions
    }));

    const mostActiveLanguage = byLanguage.length > 0 ? { language: byLanguage[0].language, codingSeconds: byLanguage[0].codingSeconds } : null;

    const projectAggregation = await Session.aggregate([
      matchStage,
      {
        $group: {
          _id: { $ifNull: ['$projectName', 'Unknown'] },
          codingSeconds: { $sum: '$durationSeconds' },
          sessions: { $sum: 1 }
        }
      },
      { $sort: { codingSeconds: -1, _id: -1 } }
    ]);

    const byProject = projectAggregation.map(item => ({
      project: item._id === '' ? 'Unknown' : item._id as string,
      codingSeconds: item.codingSeconds,
      sessions: item.sessions
    }));

    const mostActiveProject = byProject.length > 0 ? { project: byProject[0].project, codingSeconds: byProject[0].codingSeconds } : null;

    return res.status(200).json({
      success: true,
      data: {
        period: {
          startDate: startD.toISOString().split('T')[0],
          endDate: endD.toISOString().split('T')[0]
        },
        summary: {
          totalCodingSeconds,
          totalSessions,
          codingDays,
          averageSessionSeconds
        },
        dailyActivity,
        byLanguage,
        byProject,
        mostActiveDay,
        mostActiveLanguage,
        mostActiveProject
      }
    });
  } catch (error) {
    return next(error);
  }
}

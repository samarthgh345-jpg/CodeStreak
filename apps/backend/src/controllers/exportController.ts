import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Session } from '../models/Session';
import { CodingActivity, ActivitySourceType, ActivityType } from '../models/CodingActivity';
import { EntitlementService } from '../services/entitlementService';

const exportQuerySchema = z.object({
  format: z.enum(['csv', 'json']),
  from: z.string().optional().refine(val => !val || !isNaN(new Date(val).getTime()), 'Invalid date format'),
  to: z.string().optional().refine(val => !val || !isNaN(new Date(val).getTime()), 'Invalid date format'),
  source: z.enum([ActivitySourceType.VS_CODE, ActivitySourceType.GITHUB, ActivitySourceType.LEETCODE]).optional(),
});

function escapeCsvField(field: any): string {
  if (field === null || field === undefined) return '';
  const str = String(field);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportData(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;

    const parsed = exportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { message: 'Invalid query parameters', details: parsed.error.errors } });
    }

    const { format, from, to, source } = parsed.data;

    let startD: Date | undefined;
    let endD: Date | undefined;

    if (from) {
      startD = new Date(from);
      startD.setUTCHours(0, 0, 0, 0);
    }
    if (to) {
      endD = new Date(to);
      endD.setUTCHours(23, 59, 59, 999);
    }

    if (startD && endD && startD > endD) {
      return res.status(400).json({ success: false, error: { message: 'from date cannot be after to date' } });
    }

    // Entitlement enforcement
    const historyDays = await EntitlementService.getHistoryDays(userId);
    if (historyDays !== null) {
      const maxStart = new Date();
      maxStart.setUTCDate(maxStart.getUTCDate() - historyDays);
      maxStart.setUTCHours(0, 0, 0, 0);
      
      if (startD && startD < maxStart) {
        return res.status(403).json({ success: false, error: { message: `Requested date range exceeds your available history limit of ${historyDays} days.` } });
      }

      if (!startD || startD < maxStart) {
        startD = maxStart;
      }
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);

    const sessionMatchStage: any = { userId: userObjectId };
    if (startD || endD) {
      sessionMatchStage.startTime = {};
      if (startD) sessionMatchStage.startTime.$gte = startD;
      if (endD) sessionMatchStage.startTime.$lte = endD;
    }

    const activityMatchStage: any = { userId: userObjectId };
    if (startD || endD) {
      activityMatchStage.startedAt = {};
      if (startD) activityMatchStage.startedAt.$gte = startD;
      if (endD) activityMatchStage.startedAt.$lte = endD;
    }
    if (source) {
      activityMatchStage.source = source;
    }

    const promises: Promise<any[]>[] = [];
    if (!source || source === ActivitySourceType.VS_CODE) {
      promises.push(Session.find(sessionMatchStage).sort({ startTime: -1 }).lean());
    } else {
      promises.push(Promise.resolve([]));
    }

    if (!source || source !== ActivitySourceType.VS_CODE) {
      promises.push(CodingActivity.find(activityMatchStage).sort({ startedAt: -1 }).lean());
    } else {
      promises.push(Promise.resolve([]));
    }

    const [sessions, activities] = await Promise.all(promises);

    const normalizedActivities = [];

    for (const session of sessions) {
      normalizedActivities.push({
        source: ActivitySourceType.VS_CODE,
        activityType: ActivityType.CODING_SESSION,
        timestamp: session.startTime.toISOString(),
        startTime: session.startTime.toISOString(),
        endTime: session.endTime.toISOString(),
        durationSeconds: session.durationSeconds,
        title: 'VS Code Session',
        projectName: session.projectName,
        language: session.language,
        sourceActivityId: session.sessionId,
        url: undefined
      });
    }

    for (const activity of activities) {
      let url;
      if (activity.source === ActivitySourceType.GITHUB) {
         url = activity.metadata?.githubUrl;
      } else if (activity.source === ActivitySourceType.LEETCODE) {
         url = activity.metadata?.titleSlug ? `https://leetcode.com/problems/${activity.metadata.titleSlug}/` : undefined;
      }

      normalizedActivities.push({
        source: activity.source,
        activityType: activity.activityType,
        timestamp: activity.startedAt.toISOString(),
        startTime: activity.startedAt.toISOString(),
        endTime: activity.endedAt.toISOString(),
        durationSeconds: activity.durationSeconds || 0,
        title: activity.title,
        projectName: activity.projectName,
        language: activity.language,
        sourceActivityId: activity.sourceActivityId,
        url
      });
    }

    normalizedActivities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const plan = await EntitlementService.getUserPlan(userId);

    if (format === 'json') {
      const response = {
        exportedAt: new Date().toISOString(),
        plan,
        dateRange: {
          from: startD ? startD.toISOString().split('T')[0] : null,
          to: endD ? endD.toISOString().split('T')[0] : null
        },
        activities: normalizedActivities
      };
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="codestreak-export-${new Date().toISOString().split('T')[0]}.json"`);
      return res.status(200).send(JSON.stringify(response, null, 2));
    } else {
      const columns = ['source', 'activityType', 'timestamp', 'startTime', 'endTime', 'durationSeconds', 'title', 'projectName', 'language', 'sourceActivityId', 'url'];
      const rows = [columns.join(',')];
      
      for (const act of normalizedActivities) {
        const row = columns.map(col => escapeCsvField((act as any)[col]));
        rows.push(row.join(','));
      }

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="codestreak-export-${new Date().toISOString().split('T')[0]}.csv"`);
      return res.status(200).send(rows.join('\n'));
    }

  } catch (error) {
    next(error);
  }
}

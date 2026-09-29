import { Request, Response } from 'express';
import { CodingActivity, ActivitySourceType } from '../models/CodingActivity';
import mongoose from 'mongoose';
import { EntitlementService } from '../services/entitlementService';

export const getUnifiedActivity = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });
    }

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    let limit = Math.max(1, parseInt(req.query.limit as string) || 20);
    limit = Math.min(limit, 100);

    const query: any = { userId: new mongoose.Types.ObjectId(userId) };

    const { source, startDate, endDate } = req.query;

    if (source && typeof source === 'string') {
      const upperSource = source.toUpperCase();
      if (Object.values(ActivitySourceType).includes(upperSource as ActivitySourceType) || upperSource === 'VSCODE') {
         query.source = upperSource === 'VSCODE' ? ActivitySourceType.VS_CODE : upperSource;
      } else {
        return res.status(400).json({ success: false, error: { message: 'Invalid source' } });
      }
    }

    if (startDate || endDate) {
      query.startedAt = {};
      if (startDate) {
        const start = new Date(startDate as string);
        if (isNaN(start.getTime())) {
          return res.status(400).json({ success: false, error: { message: 'Invalid startDate' } });
        }
        query.startedAt.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate as string);
        if (isNaN(end.getTime())) {
          return res.status(400).json({ success: false, error: { message: 'Invalid endDate' } });
        }
        query.startedAt.$lte = end;
      }

      if (startDate && endDate) {
        const start = new Date(startDate as string);
        const end = new Date(endDate as string);
        if (start > end) {
          return res.status(400).json({ success: false, error: { message: 'startDate cannot be after endDate' } });
        }
      }
    }

    // Enforce history limits based on entitlement
    const historyDays = await EntitlementService.getHistoryDays(userId);
    if (historyDays !== null) {
      const maxStart = new Date(Date.now() - historyDays * 24 * 60 * 60 * 1000);
      if (!query.startedAt) query.startedAt = {};
      if (!query.startedAt.$gte || query.startedAt.$gte < maxStart) {
        query.startedAt.$gte = maxStart;
      }
    }
    const skip = (page - 1) * limit;

    const [activities, total] = await Promise.all([
      CodingActivity.find(query).sort({ startedAt: -1 }).skip(skip).limit(limit),
      CodingActivity.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      data: {
        activities,
        pagination: {
          page,
          limit,
          total,
          totalPages: totalPages || 1,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to fetch activity' } });
  }
};

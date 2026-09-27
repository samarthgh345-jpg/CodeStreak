import { Request, Response } from 'express';
import { Session } from '../models/Session';
import { CodingActivity, ActivitySourceType, ActivityType } from '../models/CodingActivity';
import mongoose from 'mongoose';

export const getProjects = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });
    }

    const { source = 'ALL', startDate, endDate } = req.query;

    const matchQuery: any = { userId: new mongoose.Types.ObjectId(userId) };
    const dateQuery: any = {};

    let start = new Date();
    start.setUTCDate(start.getUTCDate() - 30);
    start.setUTCHours(0,0,0,0);
    let end = new Date();
    end.setUTCHours(23, 59, 59, 999);

    if (startDate) start = new Date(startDate as string);
    if (endDate) {
      end = new Date(endDate as string);
      end.setUTCHours(23, 59, 59, 999);
    }

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ success: false, error: { message: 'Invalid dates provided.' } });
    }
    if (start > end) {
      return res.status(400).json({ success: false, error: { message: 'Start date cannot be after end date.' } });
    }
    
    const diffDays = (end.getTime() - start.getTime()) / (1000 * 3600 * 24);
    if (diffDays > 366) {
      return res.status(400).json({ success: false, error: { message: 'Date range cannot exceed 366 days.' } });
    }

    dateQuery.$gte = start;
    dateQuery.$lte = end;

    if (Object.keys(dateQuery).length > 0) {
      matchQuery.startedAt = dateQuery;
    }

    const projectMap = new Map<string, any>();

    // 1. VS Code Sessions
    if (source === 'ALL' || source === 'VSCODE') {
      const sessionMatch = { ...matchQuery };
      if (Object.keys(dateQuery).length > 0) {
        sessionMatch.startTime = dateQuery; // Sessions use startTime/endTime
        delete sessionMatch.startedAt;
      }
      
      const sessionAgg = await Session.aggregate([
        { $match: sessionMatch },
        { $group: {
            _id: '$projectName',
            codingTimeSeconds: { $sum: '$durationSeconds' },
            sessionCount: { $sum: 1 },
            lastActivityDate: { $max: '$endTime' },
            languages: { $addToSet: '$language' },
            uniqueDays: {
              $addToSet: {
                $dateToString: { format: '%Y-%m-%d', date: '$startTime', timezone: 'UTC' }
              }
            }
          }
        }
      ]);

      for (const item of sessionAgg) {
        const pName = item._id || 'Unknown Project';
        projectMap.set(pName, {
          projectKey: `project:${pName}`,
          projectName: pName,
          sources: ['VSCODE'],
          codingTimeSeconds: item.codingTimeSeconds || 0,
          sessionCount: item.sessionCount || 0,
          activityCount: 0,
          githubCommitCount: 0,
          uniqueDays: new Set(item.uniqueDays.filter(Boolean)),
          lastActivityDate: item.lastActivityDate,
          languages: new Set(item.languages.filter(Boolean))
        });
      }
    }

    // 2. CodingActivity (GitHub etc.)
    if (source === 'ALL' || source === 'GITHUB') {
      const activityMatch = { ...matchQuery };
      if (source === 'GITHUB') activityMatch.source = ActivitySourceType.GITHUB;
      
      const activityAgg = await CodingActivity.aggregate([
        { $match: activityMatch },
        { $group: {
            _id: '$projectName',
            activityCount: { $sum: 1 },
            githubCommitCount: { 
              $sum: { $cond: [{ $and: [{ $eq: ['$source', ActivitySourceType.GITHUB] }, { $eq: ['$activityType', ActivityType.COMMIT] }] }, 1, 0] } 
            },
            githubUrls: { $addToSet: { $cond: [{ $eq: ['$source', ActivitySourceType.GITHUB] }, '$metadata.githubUrl', null] } },
            lastActivityDate: { $max: '$startedAt' },
            languages: { $addToSet: '$language' },
            sources: { $addToSet: '$source' },
            uniqueDays: {
              $addToSet: {
                $dateToString: { format: '%Y-%m-%d', date: '$startedAt', timezone: 'UTC' }
              }
            }
          }
        }
      ]);

      for (const item of activityAgg) {
        const pName = item._id || 'Unknown Project';

        let repoUrl: string | undefined;
        if (item.githubUrls && Array.isArray(item.githubUrls)) {
          const validUrl = item.githubUrls.find((u: any) => typeof u === 'string' && u.startsWith('https://github.com/'));
          if (validUrl) {
            try {
              const urlObj = new URL(validUrl);
              if (urlObj.origin === 'https://github.com') {
                const parts = urlObj.pathname.split('/').filter(Boolean);
                if (parts.length >= 2) {
                  repoUrl = `https://github.com/${parts[0]}/${parts[1]}`;
                }
              }
            } catch (e) {}
          }
        }

        if (projectMap.has(pName)) {
          const existing = projectMap.get(pName);
          existing.sources = Array.from(new Set([...existing.sources, ...item.sources]));
          existing.activityCount += item.activityCount;
          existing.githubCommitCount += item.githubCommitCount;
          
          item.uniqueDays.filter(Boolean).forEach((d: string) => existing.uniqueDays.add(d));
          item.languages.filter(Boolean).forEach((l: string) => existing.languages.add(l));
          
          if (!existing.lastActivityDate || new Date(item.lastActivityDate) > new Date(existing.lastActivityDate)) {
            existing.lastActivityDate = item.lastActivityDate;
          }
          if (repoUrl && !existing.githubUrl) {
            existing.githubUrl = repoUrl;
          }
        } else {
          projectMap.set(pName, {
            projectKey: `project:${pName}`,
            projectName: pName,
            sources: item.sources,
            codingTimeSeconds: 0,
            sessionCount: 0,
            activityCount: item.activityCount,
            githubCommitCount: item.githubCommitCount,
            uniqueDays: new Set(item.uniqueDays.filter(Boolean)),
            lastActivityDate: item.lastActivityDate,
            languages: new Set(item.languages.filter(Boolean)),
            githubUrl: repoUrl
          });
        }
      }
    }

    // Finalize list
    const projects = Array.from(projectMap.values()).map(p => {
      p.codingDays = p.uniqueDays.size;
      p.languages = Array.from(p.languages);
      p.activityCount += p.sessionCount;
      delete p.uniqueDays;
      return p;
    });

    // Default sort: most recently active
    projects.sort((a, b) => new Date(b.lastActivityDate).getTime() - new Date(a.lastActivityDate).getTime());

    // Search
    const searchQuery = (req.query.search as string || '').toLowerCase();
    const filteredProjects = searchQuery ? projects.filter(p => p.projectName.toLowerCase().includes(searchQuery)) : projects;

    // Pagination
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const startIdx = (page - 1) * limit;
    const paginatedProjects = filteredProjects.slice(startIdx, startIdx + limit);
    const totalPages = Math.ceil(filteredProjects.length / limit) || 1;

    res.json({
      success: true,
      data: {
        projects: paginatedProjects,
        pagination: {
          page,
          limit,
          total: filteredProjects.length,
          pages: totalPages
        }
      }
    });
  } catch (error) {
    console.error('Projects fetch error:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch projects' } });
  }
};

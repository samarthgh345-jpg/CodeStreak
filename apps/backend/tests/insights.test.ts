import { getInsights } from '../src/controllers/sessionController';
import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Session } from '../src/models/Session';

jest.mock('../src/models/Session', () => ({
  Session: {
    aggregate: jest.fn(),
  },
}));

describe('Activity Insights API', () => {
  let req: Partial<Request>;
  let res: Partial<Response>;
  let next: jest.Mock;

  beforeEach(() => {
    req = {
      user: { userId: new mongoose.Types.ObjectId().toString(), email: 'test@example.com' },
      query: {}
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    next = jest.fn();
    jest.clearAllMocks();
  });

  const setupMockAggregate = (daily: any[], languages: any[], projects: any[]) => {
    (Session.aggregate as jest.Mock)
      .mockResolvedValueOnce(daily)
      .mockResolvedValueOnce(languages)
      .mockResolvedValueOnce(projects);
  };

  test('1. Empty dataset', async () => {
    setupMockAggregate([], [], []);
    await getInsights(req as Request, res as Response, next);
    const result = (res.json as jest.Mock).mock.calls[0][0];
    expect(result.success).toBe(true);
    expect(result.data.summary.totalSessions).toBe(0);
    expect(result.data.mostActiveDay).toBeNull();
  });

  test('2. Multiple sessions on same day', async () => {
    setupMockAggregate(
      [{ _id: '2026-09-20', codingSeconds: 3000, sessions: 3 }],
      [{ _id: 'TypeScript', codingSeconds: 3000, sessions: 3 }],
      [{ _id: 'ProjectX', codingSeconds: 3000, sessions: 3 }]
    );
    await getInsights(req as Request, res as Response, next);
    const result = (res.json as jest.Mock).mock.calls[0][0];
    expect(result.data.summary.codingDays).toBe(1);
    expect(result.data.summary.totalSessions).toBe(3);
    expect(result.data.summary.averageSessionSeconds).toBe(1000);
    expect(result.data.mostActiveDay).toEqual({ date: '2026-09-20', codingSeconds: 3000 });
  });

  test('3. Unauthorized request', async () => {
    req.user = undefined;
    await getInsights(req as Request, res as Response, next);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  test('4. Invalid startDate', async () => {
    req.query = { startDate: 'invalid-date' };
    await getInsights(req as Request, res as Response, next);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('5. startDate after endDate', async () => {
    req.query = { startDate: '2026-09-10', endDate: '2026-09-01' };
    await getInsights(req as Request, res as Response, next);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('6. Date range exceeding 366 days', async () => {
    req.query = { startDate: '2020-01-01', endDate: '2025-01-01' };
    await getInsights(req as Request, res as Response, next);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('7. Aggregation failure', async () => {
    (Session.aggregate as jest.Mock).mockRejectedValue(new Error('DB error'));
    await getInsights(req as Request, res as Response, next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  test('8. Cross-user isolation', async () => {
    setupMockAggregate([], [], []);
    await getInsights(req as Request, res as Response, next);
    const aggregateCallArgs = (Session.aggregate as jest.Mock).mock.calls[0][0];
    const matchStage = aggregateCallArgs[0];
    expect(matchStage.$match.userId.toString()).toBe(req.user!.userId);
  });
});

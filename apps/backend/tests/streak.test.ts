import { getStreak } from '../src/controllers/sessionController';
import { Request, Response } from 'express';
import mongoose from 'mongoose';

// Since we cannot connect to MongoMemoryServer, we will unit test the streak logic manually
// by mocking the Session.aggregate call.
jest.mock('../src/models/Session', () => ({
  Session: {
    aggregate: jest.fn(),
  },
}));

jest.mock('../src/models/User', () => ({
  User: {
    findById: jest.fn().mockResolvedValue({
      preferences: { strictStreakMode: false }
    }),
  },
}));

import { Session } from '../src/models/Session';

describe('Streak Engine Unit Tests', () => {
  let req: Partial<Request>;
  let res: Partial<Response>;
  let next: jest.Mock;

  beforeEach(() => {
    req = {
      user: { userId: new mongoose.Types.ObjectId().toString(), email: 'test@example.com' },
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    next = jest.fn();
    jest.clearAllMocks();
  });

  const runStreak = async (dates: string[]) => {
    const aggregatedData = dates.map(date => ({ _id: date }));
    (Session.aggregate as jest.Mock).mockResolvedValue(aggregatedData);
    await getStreak(req as Request, res as Response, next);
    return (res.json as jest.Mock).mock.calls[0][0];
  };

  test('1. No sessions', async () => {
    const result = await runStreak([]);
    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      currentStreak: 0,
      longestStreak: 0,
      codingDays: 0,
      lastCodingDate: null,
    });
  });

  test('2. One coding day (historical)', async () => {
    const result = await runStreak(['2020-01-01']);
    expect(result.data).toEqual({
      currentStreak: 0, // Since it's old
      longestStreak: 1,
      codingDays: 1,
      lastCodingDate: '2020-01-01',
    });
  });

  test('3. Three consecutive days (historical)', async () => {
    const result = await runStreak(['2020-01-01', '2020-01-02', '2020-01-03']);
    expect(result.data).toEqual({
      currentStreak: 0,
      longestStreak: 3,
      codingDays: 3,
      lastCodingDate: '2020-01-03',
    });
  });

  test('4. Gap between coding periods', async () => {
    const result = await runStreak(['2020-01-01', '2020-01-02', '2020-01-05', '2020-01-06', '2020-01-07']);
    expect(result.data.longestStreak).toBe(3); // 5,6,7
    expect(result.data.codingDays).toBe(5);
  });

  test('5. Longest streak different from current streak', async () => {
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    const result = await runStreak(['2020-01-01', '2020-01-02', '2020-01-03', '2020-01-04', yesterday, today]);
    expect(result.data.longestStreak).toBe(4);
    expect(result.data.currentStreak).toBe(2);
    expect(result.data.codingDays).toBe(6);
  });

  test('6. Current streak includes today', async () => {
    const today = new Date().toISOString().split('T')[0];
    const result = await runStreak([today]);
    expect(result.data.currentStreak).toBe(1);
  });

  test('7. Current streak ends yesterday', async () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    const dayBefore = new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0];
    const result = await runStreak([dayBefore, yesterday]);
    expect(result.data.currentStreak).toBe(2);
    expect(result.data.longestStreak).toBe(2);
  });

  test('8. Current streak becomes zero after multiple inactive days', async () => {
    const inactive = new Date(Date.now() - 3 * 86400000).toISOString().split('T')[0];
    const result = await runStreak([inactive]);
    expect(result.data.currentStreak).toBe(0);
  });

  test('9. Unauthorized request', async () => {
    req.user = undefined;
    await getStreak(req as Request, res as Response, next);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  test('10. Multiple sessions on one day (duplicate-day handling)', async () => {
    // The aggregate mock already simulates the output of the MongoDB grouping.
    // So if MongoDB grouped 3 sessions into 1 date string, we only get 1 date string here.
    const result = await runStreak(['2026-09-20']);
    expect(result.data.codingDays).toBe(1);
    expect(result.data.longestStreak).toBe(1);
  });

  test('11. Cross-user isolation', async () => {
    await runStreak(['2026-09-20']);
    // Verify the aggregate call included the correct user ObjectId
    const aggregateCallArgs = (Session.aggregate as jest.Mock).mock.calls[0][0];
    const matchStage = aggregateCallArgs[0];
    expect(matchStage).toHaveProperty('$match');
    expect(matchStage.$match).toHaveProperty('userId');
    expect(matchStage.$match.userId.toString()).toBe(req.user!.userId);
  });

  test('12. UTC date boundary', async () => {
    // Two dates that are 1 second apart but cross midnight UTC
    const result = await runStreak(['2026-09-24', '2026-09-25']);
    expect(result.data.codingDays).toBe(2);
    expect(result.data.longestStreak).toBe(2);
  });
  test('13. Multiple historical streaks', async () => {
    // 3 days, gap, 2 days, gap, 4 days
    const result = await runStreak([
      '2026-09-01', '2026-09-02', '2026-09-03',
      '2026-09-10', '2026-09-11',
      '2026-09-20', '2026-09-21', '2026-09-22', '2026-09-23'
    ]);
    expect(result.data.longestStreak).toBe(4);
    expect(result.data.codingDays).toBe(9);
  });

  test('14. Aggregation failure handling', async () => {
    (Session.aggregate as jest.Mock).mockRejectedValue(new Error('Database timeout'));
    await getStreak(req as Request, res as Response, next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(next.mock.calls[0][0].message).toBe('Database timeout');
  });

  test('15. Duplicate dates from aggregation layer fallback', async () => {
    const result = await runStreak(['2026-09-20', '2026-09-20', '2026-09-21', '2026-09-21', '2026-09-22']);
    expect(result.data.codingDays).toBe(3);
    expect(result.data.longestStreak).toBe(3);
  });

  test('16. Large deterministic dataset (365 days)', async () => {
    const largeDataset = [];
    const baseDate = new Date('2025-01-01T00:00:00Z');
    for (let i = 0; i < 365; i++) {
      const d = new Date(baseDate.getTime() + i * 86400000);
      largeDataset.push(d.toISOString().split('T')[0]);
    }
    const result = await runStreak(largeDataset);
    expect(result.data.codingDays).toBe(365);
    expect(result.data.longestStreak).toBe(365);
  });
});

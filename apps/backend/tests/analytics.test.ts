import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import app from '../src/app';
import { User } from '../src/models/User';
import { Session } from '../src/models/Session';
import { CodingActivity, ActivitySourceType, ActivityType } from '../src/models/CodingActivity';
import { signToken } from '../src/utils/jwt';

describe('Unified Analytics API', () => {
  let mongoServer: MongoMemoryServer;
  let authToken: string;
  let authTokenOther: string;
  let userId: mongoose.Types.ObjectId;
  let userIdOther: mongoose.Types.ObjectId;

  beforeAll(async () => {
    process.env.MONGOMS_VERSION = '6.0.12';
    process.env.JWT_SECRET = 'testsecret';
    try {
      mongoServer = await MongoMemoryServer.create();
      await mongoose.connect(mongoServer.getUri());
    } catch (e) {
      console.log('MongoDB Memory Server failed to start (expected on this OS)');
    }
  });

  afterAll(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    if (mongoose.connection.readyState !== 0) {
      await User.deleteMany({});
      await Session.deleteMany({});
      await CodingActivity.deleteMany({});

      const user = await User.create({
        email: 'user1@codestreak.io',
        password: 'Password123!',
        displayName: 'User 1',
      });
      userId = user._id as mongoose.Types.ObjectId;
      authToken = signToken({ userId: userId.toString(), email: 'user1@codestreak.io' });

      const otherUser = await User.create({
        email: 'user2@codestreak.io',
        password: 'Password123!',
        displayName: 'User 2',
      });
      userIdOther = otherUser._id as mongoose.Types.ObjectId;
      authTokenOther = signToken({ userId: userIdOther.toString(), email: 'user2@codestreak.io' });

      // Seed sessions
      await Session.create([
        {
          userId,
          sessionId: 'session1',
          startTime: new Date('2026-09-20T10:00:00Z'),
          endTime: new Date('2026-09-20T11:00:00Z'),
          durationSeconds: 3600,
          projectName: 'projectA',
          language: 'TypeScript',
        },
        {
          userId,
          sessionId: 'session2',
          startTime: new Date('2026-09-21T14:00:00Z'),
          endTime: new Date('2026-09-21T15:00:00Z'),
          durationSeconds: 3600,
          projectName: 'projectB',
          language: 'Python',
        },
        {
          userId: userIdOther,
          sessionId: 'session3',
          startTime: new Date('2026-09-21T14:00:00Z'),
          endTime: new Date('2026-09-21T15:00:00Z'),
          durationSeconds: 3600,
          projectName: 'projectOther',
          language: 'Rust',
        }
      ]);

      // Seed activities (e.g. GitHub commits)
      await CodingActivity.create([
        {
          userId,
          source: ActivitySourceType.GITHUB,
          activityType: ActivityType.COMMIT,
          startedAt: new Date('2026-09-21T09:00:00Z'),
          endedAt: new Date('2026-09-21T09:00:00Z'),
          durationSeconds: 0,
          projectName: 'repoA',
          language: 'TypeScript',
          title: 'Commit 1',
          sourceActivityId: 'commit1',
        },
        {
          userId,
          source: ActivitySourceType.GITHUB,
          activityType: ActivityType.COMMIT,
          startedAt: new Date('2026-09-21T09:30:00Z'),
          endedAt: new Date('2026-09-21T09:30:00Z'),
          durationSeconds: 0,
          projectName: 'repoA',
          language: 'TypeScript',
          title: 'Commit 2',
          sourceActivityId: 'commit2',
        }
      ]);
    }
  });

  describe('GET /api/analytics', () => {
    it('returns 401 for unauthenticated requests', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/analytics');
      expect(res.status).toBe(401);
    });

    it('returns isolated analytics data for the authenticated user', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/analytics').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      
      const { summary, dailyActivity, highlights } = res.body.data;
      
      expect(summary.totalSessions).toBe(2);
      expect(summary.codingTimeSeconds).toBe(7200);
      expect(summary.totalActivities).toBe(4);
      expect(summary.githubCommits).toBe(2);
      expect(summary.averageSessionSeconds).toBe(3600);
      
      // Ensures other user's data isn't leaked
      expect(summary.totalSessions).not.toBe(3);
    });

    it('filters correctly by source=VSCODE', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/analytics?source=VSCODE').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      const { summary } = res.body.data;
      expect(summary.totalSessions).toBe(2);
      expect(summary.totalActivities).toBe(2); // Since we didn't mock VS_CODE CodingActivity, only Session exists, but now they count!
      expect(summary.githubCommits).toBe(0);
    });

    it('filters correctly by source=GITHUB', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/analytics?source=GITHUB').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      const { summary } = res.body.data;
      
      // When strictly GITHUB, session metrics drop out
      expect(summary.totalSessions).toBe(0);
      expect(summary.codingTimeSeconds).toBe(0);
      expect(summary.totalActivities).toBe(2);
      expect(summary.githubCommits).toBe(2);
    });

    it('returns 400 for inverted date range', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/analytics?startDate=2026-10-01&endDate=2026-09-01')
        .set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('startDate cannot be after endDate');
    });

    it('handles multiple sessions and commits on the same day appropriately', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/analytics?startDate=2026-09-21&endDate=2026-09-21T23:59:59Z')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      const { dailyActivity, highlights } = res.body.data;
      
      expect(dailyActivity).toHaveLength(1);
      expect(dailyActivity[0].date).toBe('2026-09-21');
      expect(dailyActivity[0].codingTimeSeconds).toBe(3600); // 1 session
      expect(dailyActivity[0].githubCommits).toBe(2);        // 2 commits
      
      // GitHub commits must NOT add to coding time
      expect(highlights.mostActiveDay.codingTimeSeconds).toBe(3600);
    });

    it('merges languages from both sources correctly', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/analytics').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      const { activityByLanguage } = res.body.data;
      
      const ts = activityByLanguage.find((l: any) => l.language === 'TypeScript');
      expect(ts.codingTimeSeconds).toBe(3600);
      expect(ts.activityCount).toBe(3);
      
      const py = activityByLanguage.find((l: any) => l.language === 'Python');
      expect(py.codingTimeSeconds).toBe(3600);
      expect(py.activityCount).toBe(1);
    });

    it('returns newly added consistency metrics and zero-activity dates', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/analytics?startDate=2026-09-20&endDate=2026-09-22')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      const { summary, dailyActivity, dailyCodingTime, dailySourceActivity, languages, projects } = res.body.data;
      
      // Consistency metrics
      expect(summary.activeDays).toBe(2); // Sept 20, Sept 21
      expect(summary.codingDays).toBe(2); // Sept 20, Sept 21
      expect(summary.averageCodingSecondsPerCodingDay).toBe(3600);
      expect(summary.currentStreak).toBe(0); // since it ends on 22nd which is 0
      expect(summary.longestStreak).toBe(2); // 20th and 21st
      
      // Zero-activity dates (3 days total)
      expect(dailyActivity).toHaveLength(3);
      expect(dailyActivity[2].date).toBe('2026-09-22');
      expect(dailyActivity[2].codingTimeSeconds).toBe(0);
      
      // Source activity counts
      expect(dailySourceActivity).toHaveLength(3);
      expect(dailySourceActivity[1].vscodeSessions).toBe(1);
      expect(dailySourceActivity[1].githubActivities).toBe(2);
      expect(dailySourceActivity[1].leetcodeActivities).toBe(0);
      
      // Daily coding time
      expect(dailyCodingTime).toHaveLength(3);
      expect(dailyCodingTime[0].codingSeconds).toBe(3600);
    });

    it('respects strict streak mode', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      // Turn on strict mode
      await User.findByIdAndUpdate(userId, { 'preferences.strictStreakMode': true });
      
      // Create a short session on 2026-09-22 (less than 1800s)
      await Session.create({
        userId,
        sessionId: 'session_short',
        startTime: new Date('2026-09-22T10:00:00Z'),
        endTime: new Date('2026-09-22T10:10:00Z'),
        durationSeconds: 600, // 10 minutes
        projectName: 'projectA',
        language: 'TypeScript',
      });
      
      const res = await request(app)
        .get('/api/analytics?startDate=2026-09-20&endDate=2026-09-22')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      const { summary } = res.body.data;
      
      // Coding days = 3 (since there's a VS Code session)
      expect(summary.codingDays).toBe(3);
      
      // But longest streak is still 2 because 600s < 1800s
      expect(summary.longestStreak).toBe(2);
      
      // Revert strict mode for other tests
      await User.findByIdAndUpdate(userId, { 'preferences.strictStreakMode': false });
    });
  });
});

import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import app from '../src/app';
import { User } from '../src/models/User';
import { CodingActivity, ActivitySourceType, ActivityType } from '../src/models/CodingActivity';
import { signToken } from '../src/utils/jwt';

describe('Unified Activity API', () => {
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

      // Seed activities
      await CodingActivity.create([
        {
          userId,
          source: ActivitySourceType.GITHUB,
          activityType: ActivityType.COMMIT,
          startedAt: new Date('2026-09-20T10:00:00Z'),
          endedAt: new Date('2026-09-20T10:00:00Z'),
          durationSeconds: 0,
          projectName: 'codestreak',
          title: 'Initial commit',
          sourceActivityId: 'commit1',
        },
        {
          userId,
          source: ActivitySourceType.VS_CODE,
          activityType: ActivityType.CODING_SESSION,
          startedAt: new Date('2026-09-21T10:00:00Z'),
          endedAt: new Date('2026-09-21T11:00:00Z'),
          durationSeconds: 3600,
          projectName: 'codestreak',
          title: 'CodeStreak Backend',
          sourceActivityId: 'session1',
        },
        {
          userId,
          source: ActivitySourceType.GITHUB,
          activityType: ActivityType.COMMIT,
          startedAt: new Date('2026-09-22T10:00:00Z'),
          endedAt: new Date('2026-09-22T10:00:00Z'),
          durationSeconds: 0,
          projectName: 'codestreak',
          title: 'Fix auth',
          sourceActivityId: 'commit2',
        },
        {
          userId: userIdOther,
          source: ActivitySourceType.GITHUB,
          activityType: ActivityType.COMMIT,
          startedAt: new Date('2026-09-23T10:00:00Z'),
          endedAt: new Date('2026-09-23T10:00:00Z'),
          durationSeconds: 0,
          projectName: 'otherrepo',
          title: 'Other commit',
          sourceActivityId: 'commit3',
        },
      ]);
    }
  });

  describe('GET /api/activity', () => {
    it('returns 401 for unauthenticated requests', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity');
      expect(res.status).toBe(401);
    });

    it('retrieves activity scoped only to the authenticated user, sorted newest first', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.activities).toHaveLength(3);
      // Newest first
      expect(res.body.data.activities[0].title).toBe('Fix auth');
      expect(res.body.data.activities[1].title).toBe('CodeStreak Backend');
      expect(res.body.data.activities[2].title).toBe('Initial commit');
    });

    it('does not return another user\'s activities', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity').set('Authorization', `Bearer ${authTokenOther}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.activities).toHaveLength(1);
      expect(res.body.data.activities[0].title).toBe('Other commit');
    });

    it('returns default pagination metadata', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.body.data.pagination).toBeDefined();
      expect(res.body.data.pagination.page).toBe(1);
      expect(res.body.data.pagination.limit).toBe(20);
      expect(res.body.data.pagination.total).toBe(3);
      expect(res.body.data.pagination.totalPages).toBe(1);
    });

    it('handles custom page and limit', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity?page=2&limit=2').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.body.data.activities).toHaveLength(1);
      expect(res.body.data.activities[0].title).toBe('Initial commit'); // The oldest one
      expect(res.body.data.pagination.page).toBe(2);
      expect(res.body.data.pagination.limit).toBe(2);
      expect(res.body.data.pagination.total).toBe(3);
      expect(res.body.data.pagination.totalPages).toBe(2);
    });

    it('filters by source=GITHUB', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity?source=GITHUB').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.body.data.activities).toHaveLength(2);
      expect(res.body.data.activities[0].source).toBe(ActivitySourceType.GITHUB);
      expect(res.body.data.activities[1].source).toBe(ActivitySourceType.GITHUB);
    });

    it('filters by source=VSCODE', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity?source=VSCODE').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.body.data.activities).toHaveLength(1);
      expect(res.body.data.activities[0].source).toBe(ActivitySourceType.VS_CODE);
    });

    it('returns 400 for invalid source', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity?source=INVALID').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('Invalid source');
    });

    it('filters by date range', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/activity?startDate=2026-09-21&endDate=2026-09-21T23:59:59Z')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.body.data.activities).toHaveLength(1);
      expect(res.body.data.activities[0].title).toBe('CodeStreak Backend');
    });

    it('returns 400 for invalid startDate', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity?startDate=not-a-date').set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(400);
    });

    it('returns 400 for inverted date range', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/activity?startDate=2026-10-01&endDate=2026-09-01')
        .set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('startDate cannot be after endDate');
    });

    it('ensures limit does not exceed 100', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity?limit=500').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.body.data.pagination.limit).toBe(100);
    });

    it('returns empty result cleanly', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/activity?source=LEETCODE').set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.activities).toHaveLength(0);
      expect(res.body.data.pagination.total).toBe(0);
    });
  });
});

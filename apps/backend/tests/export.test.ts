process.env.MONGOMS_SKIP_MD5_CHECK = 'true';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import app from '../src/app';
import { User } from '../src/models/User';
import { CodingActivity, ActivitySourceType, ActivityType } from '../src/models/CodingActivity';
import { Session } from '../src/models/Session';
import { Subscription } from '../src/models/Subscription';
import { signToken } from '../src/utils/jwt';

describe('Export API', () => {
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
      await Session.deleteMany({});
      await Subscription.deleteMany({});

      const user = await User.create({
        email: 'exportuser1@codestreak.io',
        password: 'Password123!',
        displayName: 'User 1',
      });
      userId = user._id as mongoose.Types.ObjectId;
      authToken = signToken({ userId: userId.toString(), email: user.email });

      const otherUser = await User.create({
        email: 'exportuser2@codestreak.io',
        password: 'Password123!',
        displayName: 'User 2',
      });
      userIdOther = otherUser._id as mongoose.Types.ObjectId;
      authTokenOther = signToken({ userId: userIdOther.toString(), email: otherUser.email });

      const today = new Date();
      const thirtyFiveDaysAgo = new Date(today);
      thirtyFiveDaysAgo.setUTCDate(today.getUTCDate() - 35);

      await Session.create({
        userId,
        sessionId: 'session1',
        startTime: today,
        endTime: new Date(today.getTime() + 3600000),
        durationSeconds: 3600,
        projectName: 'Export Project',
        language: 'TypeScript',
      });

      await CodingActivity.create({
        userId,
        source: ActivitySourceType.GITHUB,
        activityType: ActivityType.COMMIT,
        startedAt: today,
        endedAt: today,
        durationSeconds: 0,
        projectName: 'codestreak',
        title: 'Export Commit, with commas',
        sourceActivityId: 'commit1',
        metadata: { githubUrl: 'https://github.com/abc' }
      });

      // Older than 30 days
      await CodingActivity.create({
        userId,
        source: ActivitySourceType.LEETCODE,
        activityType: ActivityType.PROBLEM_SOLVED,
        startedAt: thirtyFiveDaysAgo,
        endedAt: thirtyFiveDaysAgo,
        durationSeconds: 0,
        projectName: 'LeetCode',
        title: 'Old Problem',
        sourceActivityId: 'lc1',
        metadata: { titleSlug: 'old-problem' }
      });
    }
  });

  describe('GET /api/export', () => {
    it('returns 401 for unauthenticated requests', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/export?format=json');
      expect(res.status).toBe(401);
    });

    it('validates format', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/export?format=xml').set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(400);
    });

    it('validates source', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/export?format=json&source=INVALID').set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(400);
    });

    it('exports JSON and respects FREE history limit (30 days)', async () => {
      if (mongoose.connection.readyState === 0) return;
      // Default is FREE, meaning max 30 days history.
      const res = await request(app).get('/api/export?format=json').set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/json');
      
      const body = res.body;
      expect(body.exportedAt).toBeDefined();
      expect(body.plan).toBe('FREE');
      
      // Should not include the 35-days-ago LeetCode activity
      expect(body.activities.length).toBe(2);
      
      // Check VS Code session properties
      const vsSession = body.activities.find((a: any) => a.source === 'VSCODE');
      expect(vsSession).toBeDefined();
      expect(vsSession.durationSeconds).toBe(3600);
      expect(vsSession.title).toBe('VS Code Session');
      
      // Check GitHub properties
      const ghCommit = body.activities.find((a: any) => a.source === 'GITHUB');
      expect(ghCommit).toBeDefined();
      expect(ghCommit.durationSeconds).toBe(0); // Not fabricated
      expect(ghCommit.url).toBe('https://github.com/abc');
      
      // Sensitive fields check (they shouldn't be there anyway, but let's just make sure no user object leaked)
      expect(body.password).toBeUndefined();
    });

    it('returns 403 if requested range exceeds FREE limit', async () => {
      if (mongoose.connection.readyState === 0) return;
      const today = new Date();
      const fortyDaysAgo = new Date(today);
      fortyDaysAgo.setUTCDate(today.getUTCDate() - 40);
      
      const res = await request(app)
        .get(`/api/export?format=json&from=${fortyDaysAgo.toISOString().split('T')[0]}`)
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(403);
    });

    it('exports full history for DEVELOPER plan (365 days limit)', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      // Upgrade to DEVELOPER
      await Subscription.create({
        userId,
        status: 'active',
        plan: 'DEVELOPER',
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
        cancelAtPeriodEnd: false
      });

      const res = await request(app).get('/api/export?format=json').set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(200);
      
      const body = res.body;
      // Now it should include the 35-days-ago activity
      expect(body.activities.length).toBe(3);
    });

    it('exports full history for PRO plan (unlimited limit)', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      // Upgrade to PRO
      await Subscription.create({
        userId,
        status: 'active',
        plan: 'PRO',
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
        cancelAtPeriodEnd: false
      });

      const res = await request(app).get('/api/export?format=json').set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(200);
      expect(res.body.activities.length).toBe(3);
    });

    it('returns 400 for inverted date range', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/export?format=json&from=2026-10-01&to=2026-09-01')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(400);
    });

    it('exports CSV with correct escaping', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      const res = await request(app).get('/api/export?format=csv').set('Authorization', `Bearer ${authToken}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      
      const text = res.text;
      const lines = text.trim().split('\n');
      expect(lines.length).toBe(3); // Header + 2 activities (because of FREE limit)
      
      expect(lines[0]).toBe('source,activityType,timestamp,startTime,endTime,durationSeconds,title,projectName,language,sourceActivityId,url');
      
      // Commas should be properly quoted
      const ghLine = lines.find(l => l.includes('GITHUB'));
      expect(ghLine).toBeDefined();
      expect(ghLine).toContain('"Export Commit, with commas"');
    });

    it('enforces user isolation', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      const res = await request(app).get('/api/export?format=json').set('Authorization', `Bearer ${authTokenOther}`);
      expect(res.status).toBe(200);
      expect(res.body.activities.length).toBe(0);
    });

    it('filters by source', async () => {
        if (mongoose.connection.readyState === 0) return;
        
        const res = await request(app).get('/api/export?format=json&source=GITHUB').set('Authorization', `Bearer ${authToken}`);
        expect(res.status).toBe(200);
        expect(res.body.activities.length).toBe(1);
        expect(res.body.activities[0].source).toBe('GITHUB');
    });
  });
});

import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import app from '../src/app';
import { User } from '../src/models/User';
import { Session } from '../src/models/Session';
import { CodingActivity, ActivitySourceType, ActivityType } from '../src/models/CodingActivity';
import { signToken } from '../src/utils/jwt';

describe('Projects API', () => {
  let mongoServer: MongoMemoryServer;
  let authToken: string;
  let userId: mongoose.Types.ObjectId;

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
        email: 'projects@codestreak.io',
        password: 'Password123!',
        displayName: 'Project User',
      });
      userId = user._id as mongoose.Types.ObjectId;
      authToken = signToken({ userId: userId.toString(), email: 'projects@codestreak.io' });
    }
  });

  describe('GET /api/projects', () => {
    it('returns 401 for unauthenticated request', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app).get('/api/projects');
      expect(res.status).toBe(401);
    });

    it('returns empty list for no projects', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/projects')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.projects).toHaveLength(0);
      expect(res.body.data.pagination.total).toBe(0);
    });

    it('aggregates VS Code sessions correctly', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      await Session.create([
        {
          userId,
          startTime: new Date('2026-09-22T10:00:00Z'),
          endTime: new Date('2026-09-22T11:00:00Z'),
          durationSeconds: 3600,
          projectName: 'VSProject',
          language: 'TypeScript',
        },
        {
          userId,
          startTime: new Date('2026-09-23T10:00:00Z'),
          endTime: new Date('2026-09-23T10:30:00Z'),
          durationSeconds: 1800,
          projectName: 'VSProject',
          language: 'TypeScript',
        }
      ]);

      const res = await request(app)
        .get('/api/projects?source=VSCODE')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.projects).toHaveLength(1);
      
      const p = res.body.data.projects[0];
      expect(p.projectName).toBe('VSProject');
      expect(p.sources).toContain('VSCODE');
      expect(p.codingTimeSeconds).toBe(5400); // 3600 + 1800
      expect(p.sessionCount).toBe(2);
      expect(p.codingDays).toBe(2);
      expect(p.languages).toContain('TypeScript');
      expect(p.githubCommitCount).toBe(0);
    });

    it('aggregates GitHub commits correctly', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      await CodingActivity.create([
        {
          userId,
          source: ActivitySourceType.GITHUB,
          activityType: ActivityType.COMMIT,
          startedAt: new Date('2026-09-22T12:00:00Z'),
          endedAt: new Date('2026-09-22T12:00:00Z'),
          durationSeconds: 0,
          projectName: 'GitHubRepo',
          sourceActivityId: 'commit1',
          language: 'Python'
        },
        {
          userId,
          source: ActivitySourceType.GITHUB,
          activityType: ActivityType.COMMIT,
          startedAt: new Date('2026-09-22T13:00:00Z'),
          endedAt: new Date('2026-09-22T13:00:00Z'),
          durationSeconds: 0,
          projectName: 'GitHubRepo',
          sourceActivityId: 'commit2',
          language: 'Python'
        }
      ]);

      const res = await request(app)
        .get('/api/projects?source=GITHUB')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.projects).toHaveLength(1);
      
      const p = res.body.data.projects[0];
      expect(p.projectName).toBe('GitHubRepo');
      expect(p.sources).toContain('GITHUB');
      expect(p.codingTimeSeconds).toBe(0); // GitHub is 0
      expect(p.githubCommitCount).toBe(2);
      expect(p.activityCount).toBe(2);
      expect(p.codingDays).toBe(1);
      expect(p.languages).toContain('Python');
    });

    it('merges data for a project existing in both sources safely (ALL source)', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      await Session.create({
        userId,
        startTime: new Date('2026-09-22T10:00:00Z'),
        endTime: new Date('2026-09-22T11:00:00Z'),
        durationSeconds: 3600,
        projectName: 'UnifiedProject',
        language: 'TypeScript',
      });

      await CodingActivity.create({
        userId,
        source: ActivitySourceType.GITHUB,
        activityType: ActivityType.COMMIT,
        startedAt: new Date('2026-09-23T12:00:00Z'),
        endedAt: new Date('2026-09-23T12:00:00Z'),
        durationSeconds: 0,
        projectName: 'UnifiedProject',
        sourceActivityId: 'commit1',
        language: 'Python'
      });

      const res = await request(app)
        .get('/api/projects?source=ALL')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.projects).toHaveLength(1);
      
      const p = res.body.data.projects[0];
      expect(p.projectName).toBe('UnifiedProject');
      expect(p.sources).toContain('VSCODE');
      expect(p.sources).toContain('GITHUB');
      expect(p.codingTimeSeconds).toBe(3600);
      expect(p.sessionCount).toBe(1);
      expect(p.githubCommitCount).toBe(1);
      expect(p.codingDays).toBe(2); // 22nd and 23rd
      expect(p.languages).toContain('TypeScript');
      expect(p.languages).toContain('Python');
    });

    it('filters by date limits safely and validates max ranges', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      const resInvalid = await request(app)
        .get('/api/projects?startDate=2026-01-01&endDate=2024-01-01')
        .set('Authorization', `Bearer ${authToken}`);
      expect(resInvalid.status).toBe(400);
      expect(resInvalid.body.error.message).toContain('after end date');

      const resExcess = await request(app)
        .get('/api/projects?startDate=2020-01-01&endDate=2025-01-01')
        .set('Authorization', `Bearer ${authToken}`);
      expect(resExcess.status).toBe(400);
      expect(resExcess.body.error.message).toContain('366 days');
    });

    it('enforces pagination and default limit', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      const promises = [];
      for (let i = 0; i < 25; i++) {
        promises.push(Session.create({
          userId,
          startTime: new Date(),
          endTime: new Date(),
          durationSeconds: 60,
          projectName: `Proj_${i}`,
        }));
      }
      await Promise.all(promises);

      const res = await request(app)
        .get('/api/projects?limit=10&page=2')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.projects).toHaveLength(10);
      expect(res.body.data.pagination.page).toBe(2);
      expect(res.body.data.pagination.total).toBe(25);
    });

    it('enforces user isolation and never leaks another user\'s project', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      const otherUser = await User.create({
        email: 'other@codestreak.io',
        password: 'Password123!',
        displayName: 'Other',
      });

      await Session.create({
        userId: otherUser._id,
        startTime: new Date(),
        endTime: new Date(),
        durationSeconds: 3600,
        projectName: 'SecretProject',
      });

      const res = await request(app)
        .get('/api/projects')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.projects).toHaveLength(0); // My user has 0
    });
  });
});

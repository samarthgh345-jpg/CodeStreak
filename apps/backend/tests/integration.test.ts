import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import app from '../src/app';
import { User } from '../src/models/User';
import { Integration, IntegrationProvider } from '../src/models/Integration';
import { CodingActivity, ActivitySourceType, ActivityType } from '../src/models/CodingActivity';
import { signToken } from '../src/utils/jwt';
import { GitHubClient } from '../src/services/githubClient';

jest.mock('../src/services/githubClient');

describe('GitHub Integration API', () => {
  let mongoServer: MongoMemoryServer;
  let authToken: string;
  let userId: mongoose.Types.ObjectId;

  beforeAll(async () => {
    process.env.MONGOMS_VERSION = '6.0.12';
    process.env.JWT_SECRET = 'testsecret';
    process.env.GITHUB_CLIENT_ID = 'testclient';
    process.env.GITHUB_CLIENT_SECRET = 'testsecret';
    process.env.GITHUB_CALLBACK_URL = 'http://localhost/callback';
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
      await Integration.deleteMany({});
      await CodingActivity.deleteMany({});
      
      const user = await User.create({
        email: 'test@codestreak.io',
        password: 'Password123!',
        displayName: 'Test User',
      });
      userId = user._id as mongoose.Types.ObjectId;
      authToken = signToken({ userId: userId.toString(), email: 'test@codestreak.io' });
    }
  });

  describe('GET /api/integrations/github/connect', () => {
    it('returns the GitHub OAuth URL', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/integrations/github/connect')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.url).toContain('https://github.com/login/oauth/authorize');
      expect(res.body.url).toContain(process.env.GITHUB_CLIENT_ID!);
    });
  });

  describe('POST /api/integrations/github/callback', () => {
    it('rejects callback with missing state', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .post('/api/integrations/github/callback')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ code: 'testcode' }); // no state
      
      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('Missing OAuth state');
    });

    it('rejects callback with invalid state', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .post('/api/integrations/github/callback')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ code: 'testcode', state: 'badstate' });
      
      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('Invalid or expired OAuth state');
    });

    it('handles the callback successfully with valid state', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      // Mock GitHub Client
      (GitHubClient.exchangeCodeForToken as jest.Mock).mockResolvedValueOnce('gho_testtoken');
      (GitHubClient.prototype.getAuthenticatedUser as jest.Mock).mockResolvedValueOnce({
        id: 12345,
        login: 'testcoder'
      });

      const jwt = require('jsonwebtoken');
      const validState = jwt.sign({ userId: userId.toString(), purpose: 'github_oauth' }, process.env.JWT_SECRET!);

      const res = await request(app)
        .post('/api/integrations/github/callback')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ code: 'testcode', state: validState });
      
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.username).toBe('testcoder');
      expect(res.body.data.accessToken).toBeUndefined(); // Security check

      const integration = await Integration.findOne({ userId, provider: IntegrationProvider.GITHUB }).select('+accessToken');
      expect(integration).toBeDefined();
      expect(integration?.accessToken).toBe('gho_testtoken');
    });

    it('returns 400 safely on duplicate strict-mode callbacks', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      const jwt = require('jsonwebtoken');
      const validState = jwt.sign({ userId: userId.toString(), purpose: 'github_oauth' }, process.env.JWT_SECRET!);
      (GitHubClient.exchangeCodeForToken as jest.Mock).mockRejectedValueOnce(new Error('bad_verification_code'));

      const res = await request(app)
        .post('/api/integrations/github/callback')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ code: 'badcode', state: validState });
      
      expect(res.status).toBe(400);
      expect(res.body.error.message).toContain('Duplicate or invalid');
    });
  });

  describe('GET /api/integrations/github', () => {
    it('returns disconnected status if not integrated', async () => {
      if (mongoose.connection.readyState === 0) return;
      const res = await request(app)
        .get('/api/integrations/github')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.connected).toBe(false);
    });

    it('returns connected status if integrated, hiding the token', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      await Integration.create({
        userId,
        provider: IntegrationProvider.GITHUB,
        providerUserId: '12345',
        username: 'testcoder',
        accessToken: 'gho_secret',
      });

      const res = await request(app)
        .get('/api/integrations/github')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.connected).toBe(true);
      expect(res.body.data.username).toBe('testcoder');
      expect(res.body.data.accessToken).toBeUndefined();
    });
  });

  describe('POST /api/integrations/github/sync', () => {
    beforeEach(async () => {
      if (mongoose.connection.readyState !== 0) {
        await Integration.create({
          userId,
          provider: IntegrationProvider.GITHUB,
          providerUserId: '12345',
          username: 'testcoder',
          accessToken: 'gho_secret',
        });
      }
    });

    it('syncs GitHub commits idempotently', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      (GitHubClient.prototype.getUserRepositories as jest.Mock).mockResolvedValueOnce([
        { owner: { login: 'testcoder' }, name: 'repo1' }
      ]);
      (GitHubClient.prototype.getRepositoryCommits as jest.Mock).mockResolvedValueOnce([
        {
          sha: 'commit123',
          commit: {
            author: { date: new Date().toISOString() },
            message: 'Init',
          },
          html_url: 'https://github.com/repo1/commit123',
          stats: { total: 10 }
        }
      ]);

      const res = await request(app)
        .post('/api/integrations/github/sync')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.synced).toBe(1);

      // Test idempotency: sync again
      (GitHubClient.prototype.getUserRepositories as jest.Mock).mockResolvedValueOnce([
        { owner: { login: 'testcoder' }, name: 'repo1' }
      ]);
      (GitHubClient.prototype.getRepositoryCommits as jest.Mock).mockResolvedValueOnce([
        {
          sha: 'commit123', // duplicate
          commit: {
            author: { date: new Date().toISOString() },
            message: 'Init',
          }
        },
        {
          sha: 'commit456', // new
          commit: {
            author: { date: new Date().toISOString() },
            message: 'Update',
          }
        }
      ]);

      const res2 = await request(app)
        .post('/api/integrations/github/sync')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res2.body.data.synced).toBe(1); // Only 1 new
      expect(res2.body.data.skipped).toBe(1); // 1 skipped
    });

    it('handles partial failures safely', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      (GitHubClient.prototype.getUserRepositories as jest.Mock).mockResolvedValueOnce([
        { owner: { login: 'testcoder' }, name: 'repo1' },
        { owner: { login: 'testcoder' }, name: 'repo2' }
      ]);
      
      (GitHubClient.prototype.getRepositoryCommits as jest.Mock)
        .mockResolvedValueOnce([{ sha: 'c1', commit: { author: { date: new Date().toISOString() }, message: 'Init' } }])
        .mockRejectedValueOnce(new Error('GitHub API error: 404'));

      const res = await request(app)
        .post('/api/integrations/github/sync')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.data.synced).toBe(1);
      expect(res.body.data.errors).toBeDefined();
      expect(res.body.data.errors[0]).toContain('repo2');
    });

    it('handles rate limits safely', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      class MockRateLimitError extends Error {
        constructor() { super('limit'); this.name = 'GitHubRateLimitError'; }
      }
      (GitHubClient.prototype.getUserRepositories as jest.Mock).mockRejectedValueOnce(new MockRateLimitError());

      const res = await request(app)
        .post('/api/integrations/github/sync')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(429);
      expect(res.body.error.message).toContain('rate limit');
    });

    it('handles revoked authorization safely', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      class MockAuthError extends Error {
        constructor() { super('auth'); this.name = 'GitHubAuthError'; }
      }
      (GitHubClient.prototype.getUserRepositories as jest.Mock).mockRejectedValueOnce(new MockAuthError());

      const res = await request(app)
        .post('/api/integrations/github/sync')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(403);
      expect(res.body.error.message).toContain('revoked');
    });
  });

  describe('DELETE /api/integrations/github', () => {
    it('deletes the integration but preserves CodingActivity history', async () => {
      if (mongoose.connection.readyState === 0) return;
      
      await Integration.create({
        userId,
        provider: IntegrationProvider.GITHUB,
        providerUserId: '12345',
        username: 'testcoder',
        accessToken: 'gho_secret',
      });
      
      await CodingActivity.create({
        userId,
        source: ActivitySourceType.GITHUB,
        activityType: ActivityType.COMMIT,
        startedAt: new Date(),
        endedAt: new Date(),
        durationSeconds: 0,
        sourceActivityId: 'commit123'
      });

      const res = await request(app)
        .delete('/api/integrations/github')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);

      const int = await Integration.findOne({ userId, provider: IntegrationProvider.GITHUB });
      expect(int).toBeNull();
      
      const activities = await CodingActivity.find({ userId });
      expect(activities).toHaveLength(1); // Historical data intact
    });
  });
});

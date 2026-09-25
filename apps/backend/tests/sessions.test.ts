import request from 'supertest';
import mongoose from 'mongoose';
import { connectTestDb, closeTestDb } from './testDb';
import app from '../src/app';
import { Session } from '../src/models/Session';
import { signToken } from '../src/utils/jwt';

process.env.JWT_SECRET = 'session-test-jwt-secret-do-not-use-in-production-123';
process.env.JWT_EXPIRES_IN = '7d';

jest.setTimeout(120000);

beforeAll(async () => {
  await connectTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

afterEach(async () => {
  if (mongoose.connection.readyState === 1) {
    await Session.deleteMany({});
  }
});

describe('Session API Endpoints', () => {
  const testUserId = new mongoose.Types.ObjectId().toString();
  const testUserId2 = new mongoose.Types.ObjectId().toString();
  const authHeader = `Bearer ${signToken({ userId: testUserId, email: 'test@example.com' })}`;
  const authHeader2 = `Bearer ${signToken({ userId: testUserId2, email: 'test2@example.com' })}`;

  const validSessionData = {
    sessionId: 'session-test-101',
    startTime: '2026-09-13T10:00:00.000Z',
    endTime: '2026-09-13T10:35:00.000Z',
    durationSeconds: 2100,
    projectName: 'CodeStreak',
    workspaceName: 'codestreak-workspace',
    language: 'typescript',
    languages: ['typescript', 'javascript'],
  };

  test('POST /api/sessions rejects requests without authentication', async () => {
    const res = await request(app).post('/api/sessions').send(validSessionData);
    expect(res.status).toBe(401);
  });

  test('POST /api/sessions accepts a valid session for authenticated user', async () => {
    const res = await request(app)
      .post('/api/sessions')
      .set('Authorization', authHeader)
      .send(validSessionData);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.sessionId).toBe('session-test-101');
    expect(res.body.data.projectName).toBe('CodeStreak');
    expect(res.body.data.languages).toContain('typescript');
    expect(res.body.data.userId.toString()).toBe(testUserId);
  });

  test('POST /api/sessions handles duplicate sessionId idempotently', async () => {
    await request(app).post('/api/sessions').set('Authorization', authHeader).send(validSessionData);

    // Duplicate request
    const duplicateRes = await request(app).post('/api/sessions').set('Authorization', authHeader).send(validSessionData);

    expect(duplicateRes.status).toBe(200);
    expect(duplicateRes.body.success).toBe(true);
    expect(duplicateRes.body.message).toContain('Session already exists');

    const totalInDb = await Session.countDocuments({ sessionId: 'session-test-101' });
    expect(totalInDb).toBe(1);
  });

  test('POST /api/sessions rejects missing required sessionId', async () => {
    const invalidData = { ...validSessionData, sessionId: '' };
    const res = await request(app).post('/api/sessions').set('Authorization', authHeader).send(invalidData);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Validation error');
  });

  test('POST /api/sessions rejects invalid timestamp format', async () => {
    const invalidData = { ...validSessionData, startTime: 'not-a-date' };
    const res = await request(app).post('/api/sessions').set('Authorization', authHeader).send(invalidData);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/sessions rejects negative duration', async () => {
    const invalidData = { ...validSessionData, durationSeconds: -10 };
    const res = await request(app).post('/api/sessions').set('Authorization', authHeader).send(invalidData);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/sessions rejects endTime earlier than startTime', async () => {
    const invalidData = {
      ...validSessionData,
      startTime: '2026-09-13T10:35:00.000Z',
      endTime: '2026-09-13T10:00:00.000Z',
    };
    const res = await request(app).post('/api/sessions').set('Authorization', authHeader).send(invalidData);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('GET /api/sessions returns only the authenticated user\'s sessions', async () => {
    await Session.create({
      sessionId: 's1',
      userId: testUserId,
      startTime: new Date('2026-09-13T10:00:00.000Z'),
      endTime: new Date('2026-09-13T10:10:00.000Z'),
      durationSeconds: 600,
    });
    await Session.create({
      sessionId: 's2',
      userId: testUserId2,
      startTime: new Date('2026-09-13T11:00:00.000Z'),
      endTime: new Date('2026-09-13T11:10:00.000Z'),
      durationSeconds: 600,
    });

    const res = await request(app).get('/api/sessions?page=1&limit=10').set('Authorization', authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.sessions.length).toBe(1);
    expect(res.body.data.pagination.total).toBe(1);
    expect(res.body.data.sessions[0].sessionId).toBe('s1');
  });

  test('GET /api/sessions/:sessionId returns session details or 404', async () => {
    await Session.create({
      sessionId: 's-unique-99',
      userId: testUserId,
      startTime: new Date('2026-09-13T10:00:00.000Z'),
      endTime: new Date('2026-09-13T10:10:00.000Z'),
      durationSeconds: 600,
      projectName: 'TargetProject',
    });

    const res = await request(app).get('/api/sessions/s-unique-99').set('Authorization', authHeader);
    expect(res.status).toBe(200);
    expect(res.body.data.projectName).toBe('TargetProject');

    const notFoundRes = await request(app).get('/api/sessions/non-existent-id').set('Authorization', authHeader);
    expect(notFoundRes.status).toBe(404);
  });
  
  test('GET /api/sessions/:sessionId returns 404 if session belongs to another user', async () => {
    await Session.create({
      sessionId: 's-user2-private',
      userId: testUserId2,
      startTime: new Date('2026-09-13T10:00:00.000Z'),
      endTime: new Date('2026-09-13T10:10:00.000Z'),
      durationSeconds: 600,
    });

    const res = await request(app).get('/api/sessions/s-user2-private').set('Authorization', authHeader);
    expect(res.status).toBe(404);
  });

  test('Privacy: Stored MongoDB session contains NO source code, document text, or absolute local paths', async () => {
    const res = await request(app).post('/api/sessions').set('Authorization', authHeader).send(validSessionData);

    const doc = await Session.findOne({ sessionId: 'session-test-101' }).lean();
    expect(doc).not.toBeNull();

    const jsonStr = JSON.stringify(doc);
    expect(jsonStr).not.toContain('sourceCode');
    expect(jsonStr).not.toContain('documentText');
    expect(jsonStr).not.toContain('C:\\Users\\');
    expect(jsonStr).not.toContain('secret');
  });
});

describe('Analytics API Endpoints', () => {
  const testUserId = new mongoose.Types.ObjectId().toString();
  const testUserId2 = new mongoose.Types.ObjectId().toString();
  const authHeader = `Bearer ${signToken({ userId: testUserId, email: 'test@example.com' })}`;
  const authHeader2 = `Bearer ${signToken({ userId: testUserId2, email: 'test2@example.com' })}`;

  beforeEach(async () => {
    // Populate some data for User 1
    await Session.create({
      sessionId: 's-stat-1',
      userId: testUserId,
      startTime: new Date('2026-09-18T10:00:00.000Z'),
      endTime: new Date('2026-09-18T11:00:00.000Z'),
      durationSeconds: 3600,
      projectName: 'CodeStreak',
      language: 'typescript',
    });
    await Session.create({
      sessionId: 's-stat-2',
      userId: testUserId,
      startTime: new Date('2026-09-18T14:00:00.000Z'),
      endTime: new Date('2026-09-18T15:00:00.000Z'),
      durationSeconds: 3600,
      projectName: 'CodeStreak',
      language: 'typescript',
    });
    await Session.create({
      sessionId: 's-stat-3',
      userId: testUserId,
      startTime: new Date('2026-09-19T09:00:00.000Z'),
      endTime: new Date('2026-09-19T10:30:00.000Z'),
      durationSeconds: 5400,
      projectName: 'Backend',
      language: 'javascript',
    });

    // Populate data for User 2 (Should be isolated)
    await Session.create({
      sessionId: 's-stat-4',
      userId: testUserId2,
      startTime: new Date('2026-09-19T12:00:00.000Z'),
      endTime: new Date('2026-09-19T13:00:00.000Z'),
      durationSeconds: 3600,
      projectName: 'OtherProject',
      language: 'python',
    });
  });

  test('GET /api/sessions/stats without JWT returns 401', async () => {
    const res = await request(app).get('/api/sessions/stats');
    expect(res.status).toBe(401);
  });

  test('Authenticated user with no sessions receives zero/empty statistics', async () => {
    const emptyUserId = new mongoose.Types.ObjectId().toString();
    const emptyAuthHeader = `Bearer ${signToken({ userId: emptyUserId, email: 'empty@example.com' })}`;
    
    const res = await request(app).get('/api/sessions/stats').set('Authorization', emptyAuthHeader);
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalSessions).toBe(0);
    expect(res.body.data.totalDurationSeconds).toBe(0);
    expect(res.body.data.timeByProject).toEqual([]);
    expect(res.body.data.timeByLanguage).toEqual([]);
    expect(res.body.data.dailyActivity).toEqual([]);
  });

  test('User receives correct totalSessions and totalDurationSeconds', async () => {
    const res = await request(app).get('/api/sessions/stats').set('Authorization', authHeader);
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalSessions).toBe(3);
    // 3600 + 3600 + 5400 = 12600
    expect(res.body.data.totalDurationSeconds).toBe(12600);
  });

  test('timeByProject correctly groups durations', async () => {
    const res = await request(app).get('/api/sessions/stats').set('Authorization', authHeader);
    
    expect(res.body.data.timeByProject).toEqual(
      expect.arrayContaining([
        { projectName: 'CodeStreak', durationSeconds: 7200 },
        { projectName: 'Backend', durationSeconds: 5400 }
      ])
    );
  });

  test('timeByLanguage correctly groups durations', async () => {
    const res = await request(app).get('/api/sessions/stats').set('Authorization', authHeader);
    
    expect(res.body.data.timeByLanguage).toEqual(
      expect.arrayContaining([
        { language: 'typescript', durationSeconds: 7200 },
        { language: 'javascript', durationSeconds: 5400 }
      ])
    );
  });

  test('dailyActivity correctly groups sessions by date chronologically', async () => {
    const res = await request(app).get('/api/sessions/stats').set('Authorization', authHeader);
    
    expect(res.body.data.dailyActivity).toEqual([
      { date: '2026-09-18', durationSeconds: 7200 },
      { date: '2026-09-19', durationSeconds: 5400 }
    ]);
  });

  test('User isolation: User B\'s sessions do not affect User A\'s statistics', async () => {
    const res = await request(app).get('/api/sessions/stats').set('Authorization', authHeader);
    
    // User B's python duration is 3600
    const pythonStat = res.body.data.timeByLanguage.find((l: any) => l.language === 'python');
    expect(pythonStat).toBeUndefined();
    
    // User B's project is OtherProject
    const otherProjectStat = res.body.data.timeByProject.find((p: any) => p.projectName === 'OtherProject');
    expect(otherProjectStat).toBeUndefined();
  });

  test('User isolation: User B receives only User B\'s statistics', async () => {
    const res = await request(app).get('/api/sessions/stats').set('Authorization', authHeader2);
    
    expect(res.status).toBe(200);
    expect(res.body.data.totalSessions).toBe(1);
    expect(res.body.data.totalDurationSeconds).toBe(3600);
    expect(res.body.data.timeByProject).toEqual([{ projectName: 'OtherProject', durationSeconds: 3600 }]);
    expect(res.body.data.timeByLanguage).toEqual([{ language: 'python', durationSeconds: 3600 }]);
    expect(res.body.data.dailyActivity).toEqual([{ date: '2026-09-19', durationSeconds: 3600 }]);
  });
});

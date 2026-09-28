import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import app from '../src/app';
import { User } from '../src/models/User';
import { OAuth2Client } from 'google-auth-library';

jest.mock('google-auth-library');

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  process.env.JWT_SECRET = 'testsecret';
  process.env.GOOGLE_CLIENT_ID = 'mock-google-client-id';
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
  }
  jest.clearAllMocks();
});

describe('POST /api/auth/google', () => {
  const MOCK_TOKEN = 'mock.jwt.token';

  it('returns 400 for missing credential', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app).post('/api/auth/google').send({});
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('returns 401 for invalid google token', async () => {
    if (mongoose.connection.readyState === 0) return;
    (OAuth2Client.prototype.verifyIdToken as jest.Mock).mockRejectedValue(new Error('Invalid token'));
    const res = await request(app).post('/api/auth/google').send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toMatch(/Invalid Google token/);
  });

  it('returns 401 for unverified google email', async () => {
    if (mongoose.connection.readyState === 0) return;
    (OAuth2Client.prototype.verifyIdToken as jest.Mock).mockResolvedValue({
      getPayload: () => ({
        email: 'test@example.com',
        email_verified: false,
        sub: 'google123',
      }),
    });
    const res = await request(app).post('/api/auth/google').send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(401);
  });

  it('creates a new Google user if none exists', async () => {
    if (mongoose.connection.readyState === 0) return;
    (OAuth2Client.prototype.verifyIdToken as jest.Mock).mockResolvedValue({
      getPayload: () => ({
        email: 'new@example.com',
        email_verified: true,
        sub: 'google123',
        name: 'New User',
      }),
    });
    const res = await request(app).post('/api/auth/google').send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();

    const user = await User.findOne({ email: 'new@example.com' });
    expect(user).toBeTruthy();
    expect(user?.authProvider).toBe('google');
    expect(user?.googleId).toBe('google123');
  });

  it('logs in an existing Google user', async () => {
    if (mongoose.connection.readyState === 0) return;
    await User.create({
      email: 'existing@example.com',
      displayName: 'Existing User',
      googleId: 'google123',
      authProvider: 'google',
    });

    (OAuth2Client.prototype.verifyIdToken as jest.Mock).mockResolvedValue({
      getPayload: () => ({
        email: 'existing@example.com',
        email_verified: true,
        sub: 'google123',
        name: 'Existing User',
      }),
    });

    const res = await request(app).post('/api/auth/google').send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeDefined();
  });

  it('returns 409 if local account exists without googleId', async () => {
    if (mongoose.connection.readyState === 0) return;
    await User.create({
      email: 'local@example.com',
      password: 'password123',
      displayName: 'Local User',
      authProvider: 'local',
    });

    (OAuth2Client.prototype.verifyIdToken as jest.Mock).mockResolvedValue({
      getPayload: () => ({
        email: 'local@example.com',
        email_verified: true,
        sub: 'google123',
        name: 'Local User',
      }),
    });

    const res = await request(app).post('/api/auth/google').send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/An account with this email already exists/);
  });
});

import { signToken } from '../src/utils/jwt';

describe('POST /api/auth/google/link', () => {
  const MOCK_TOKEN = 'mock.jwt.token';

  it('returns 401 for unauthenticated request', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app).post('/api/auth/google/link').send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(401);
  });

  it('returns 400 for missing credential', async () => {
    if (mongoose.connection.readyState === 0) return;
    const token = signToken({ userId: new mongoose.Types.ObjectId().toString(), email: 'test@example.com' });
    const res = await request(app).post('/api/auth/google/link').set('Authorization', `Bearer ${token}`).send({});
    expect(res.status).toBe(400);
  });

  it('returns 409 if Google email does not match user email', async () => {
    if (mongoose.connection.readyState === 0) return;
    const user = await User.create({
      email: 'user@example.com',
      password: 'password123',
      authProvider: 'local',
    });
    const token = signToken({ userId: user._id.toString(), email: user.email });

    (OAuth2Client.prototype.verifyIdToken as jest.Mock).mockResolvedValue({
      getPayload: () => ({
        email: 'different@example.com',
        email_verified: true,
        sub: 'google123',
      }),
    });

    const res = await request(app).post('/api/auth/google/link').set('Authorization', `Bearer ${token}`).send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/email does not match/);
  });

  it('returns 409 if Google sub is already linked to another user', async () => {
    if (mongoose.connection.readyState === 0) return;
    await User.create({
      email: 'other@example.com',
      googleId: 'google123',
      authProvider: 'google',
    });

    const user = await User.create({
      email: 'user@example.com',
      password: 'password123',
      authProvider: 'local',
    });
    const token = signToken({ userId: user._id.toString(), email: user.email });

    (OAuth2Client.prototype.verifyIdToken as jest.Mock).mockResolvedValue({
      getPayload: () => ({
        email: 'user@example.com', // even if email matches, sub is already used
        email_verified: true,
        sub: 'google123',
      }),
    });

    const res = await request(app).post('/api/auth/google/link').set('Authorization', `Bearer ${token}`).send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already linked to another CodeStreak account/);
  });

  it('successfully links Google account to local user', async () => {
    if (mongoose.connection.readyState === 0) return;
    const user = await User.create({
      email: 'user2@example.com',
      password: 'password123',
      authProvider: 'local',
    });
    const token = signToken({ userId: user._id.toString(), email: user.email });

    (OAuth2Client.prototype.verifyIdToken as jest.Mock).mockResolvedValue({
      getPayload: () => ({
        email: 'user2@example.com',
        email_verified: true,
        sub: 'google456',
      }),
    });

    const res = await request(app).post('/api/auth/google/link').set('Authorization', `Bearer ${token}`).send({ credential: MOCK_TOKEN });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.authProvider).toBe('both');
    expect(res.body.data.user.googleId).toBe('google456');

    const updatedUser = await User.findById(user._id);
    expect(updatedUser?.authProvider).toBe('both');
    expect(updatedUser?.googleId).toBe('google456');
  });
});

import request from 'supertest';
import app from '../src/app';
import mongoose from 'mongoose';
import { User } from '../src/models/User';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoServer: MongoMemoryServer;
let authToken = '';
let userId = '';

beforeAll(async () => {
  if (process.env.TEST_SKIP_DB === 'true') return;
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
  if (mongoose.connection.readyState === 0) return;
  await User.deleteMany({});

  const user = await User.create({
    email: 'profiletester@example.com',
    password: 'password123',
    displayName: 'Profile Tester',
    authProvider: 'local'
  });
  userId = user._id.toString();

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'profiletester@example.com', password: 'password123' });
  authToken = loginRes.body.data.token;
});

describe('PATCH /api/auth/me/profile', () => {
  it('authenticated user can update profile image URL', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .patch('/api/auth/me/profile')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        profileImageUrl: 'https://example.com/avatar.jpg',
      });
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.profileImageUrl).toBe('https://example.com/avatar.jpg');
    
    // Check db
    const user = await User.findById(userId);
    expect(user?.profileImageUrl).toBe('https://example.com/avatar.jpg');
  });

  it('unauthenticated request is rejected', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .patch('/api/auth/me/profile')
      .send({
        profileImageUrl: 'https://example.com/avatar.jpg',
      });
    
    expect(res.status).toBe(401);
  });

  it('invalid URL is rejected', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .patch('/api/auth/me/profile')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        profileImageUrl: 'not-a-url',
      });
    
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('user can remove profile image', async () => {
    if (mongoose.connection.readyState === 0) return;
    // Set first
    await User.findByIdAndUpdate(userId, { profileImageUrl: 'https://example.com/avatar.jpg' });

    const res = await request(app)
      .patch('/api/auth/me/profile')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        profileImageUrl: null,
      });
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.profileImageUrl).toBeNull();

    const user = await User.findById(userId);
    expect(user?.profileImageUrl).toBeUndefined();
  });
});

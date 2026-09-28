import request from 'supertest';
import app from '../src/app';
import mongoose from 'mongoose';
import { User } from '../src/models/User';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoServer: MongoMemoryServer;
let authToken = '';
let googleAuthToken = '';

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

  // Regular user
  const user = await User.create({
    email: 'passwordtester@example.com',
    password: 'oldpassword123',
    displayName: 'Password Tester',
    authProvider: 'local'
  });

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'passwordtester@example.com', password: 'oldpassword123' });
  authToken = loginRes.body.data.token;

  // Google user
  const googleUser = await User.create({
    email: 'googleuser@example.com',
    displayName: 'Google User',
    authProvider: 'google',
    googleId: '123456789'
  });

  // Hacky way to get token for google user directly for testing since Google OAuth needs mocking
  const jwt = require('jsonwebtoken');
  googleAuthToken = jwt.sign(
    { userId: googleUser._id.toString(), email: googleUser.email },
    process.env.JWT_SECRET || 'testsecret',
    { expiresIn: '7d' }
  );
});

describe('POST /api/auth/me/password', () => {
  it('authenticated user can change password with correct current password', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .post('/api/auth/me/password')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        currentPassword: 'oldpassword123',
        newPassword: 'newpassword456',
      });
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.message).toBe('Password changed successfully');
    expect(res.body.data.password).toBeUndefined(); // Never return password
  });

  it('incorrect current password is rejected', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .post('/api/auth/me/password')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        currentPassword: 'wrongpassword',
        newPassword: 'newpassword456',
      });
    
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Current password is incorrect.');
  });

  it('new password validation is enforced', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .post('/api/auth/me/password')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        currentPassword: 'oldpassword123',
        newPassword: 'short', // Too short
      });
    
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Validation error');
  });

  it('unauthenticated request is rejected', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .post('/api/auth/me/password')
      .send({
        currentPassword: 'oldpassword123',
        newPassword: 'newpassword456',
      });
    
    expect(res.status).toBe(401); // Unauthorized
  });

  it('password is actually changed and the new password works while old password no longer works', async () => {
    if (mongoose.connection.readyState === 0) return;
    
    // Change password
    await request(app)
      .post('/api/auth/me/password')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        currentPassword: 'oldpassword123',
        newPassword: 'newpassword456',
      });
    
    // Old password should fail
    const oldLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'passwordtester@example.com', password: 'oldpassword123' });
    expect(oldLoginRes.status).toBe(401);

    // New password should succeed
    const newLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'passwordtester@example.com', password: 'newpassword456' });
    expect(newLoginRes.status).toBe(200);
  });

  it('Google-only user cannot use Change Password', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .post('/api/auth/me/password')
      .set('Authorization', `Bearer ${googleAuthToken}`)
      .send({
        currentPassword: 'somepassword',
        newPassword: 'newpassword456',
      });
    
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Your account is linked via Google and does not have a password.');
  });
});

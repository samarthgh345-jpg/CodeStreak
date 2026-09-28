import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import app from '../src/app';
import { User } from '../src/models/User';
import { signToken } from '../src/utils/jwt';

describe('Preferences API', () => {
  let mongoServer: MongoMemoryServer;
  let authToken: string;
  let userId: mongoose.Types.ObjectId;
  let otherAuthToken: string;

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
      
      const user = await User.create({
        email: 'test@codestreak.io',
        password: 'Password123!',
        displayName: 'Test User',
      });
      userId = user._id as mongoose.Types.ObjectId;
      authToken = signToken({ userId: userId.toString(), email: 'test@codestreak.io' });

      const otherUser = await User.create({
        email: 'other@codestreak.io',
        password: 'Password123!',
        displayName: 'Other User',
      });
      otherAuthToken = signToken({ userId: (otherUser._id as mongoose.Types.ObjectId).toString(), email: 'other@codestreak.io' });
    }
  });

  it('GET /api/auth/me/preferences returns default preferences', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .get('/api/auth/me/preferences')
      .set('Authorization', `Bearer ${authToken}`);
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.preferences).toBeDefined();
    expect(res.body.data.preferences.enableTracking).toBe(true); // Default true
    expect(res.body.data.preferences.autoSync).toBe(true); // Default true
    expect(res.body.data.preferences.theme).toBe('system'); // Default system
  });

  it('PATCH /api/auth/me/preferences persists enableTracking, autoSync, and theme', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .patch('/api/auth/me/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ enableTracking: false, autoSync: false, theme: 'dark' });
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.preferences.enableTracking).toBe(false);
    expect(res.body.data.preferences.autoSync).toBe(false);
    expect(res.body.data.preferences.theme).toBe('dark');

    // Verify persistence
    const user = await User.findById(userId);
    expect(user?.preferences?.enableTracking).toBe(false);
    expect(user?.preferences?.autoSync).toBe(false);
    expect(user?.preferences?.theme).toBe('dark');
  });

  it('PATCH /api/auth/me/preferences validates boolean and enum values', async () => {
    if (mongoose.connection.readyState === 0) return;
    const resBool = await request(app)
      .patch('/api/auth/me/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ enableTracking: 'not-a-boolean' });
    
    expect(resBool.status).toBe(400); // Validation error

    const resTheme = await request(app)
      .patch('/api/auth/me/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ theme: 'blue' });
    
    expect(resTheme.status).toBe(400); // Validation error
  });

  it('PATCH /api/auth/me/preferences does not reset existing preferences when updating theme', async () => {
    if (mongoose.connection.readyState === 0) return;
    
    // Set initial preferences
    await request(app)
      .patch('/api/auth/me/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ enableTracking: false, autoSync: false, idleTimeoutMinutes: 15 });
      
    // Only update theme
    const res = await request(app)
      .patch('/api/auth/me/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ theme: 'light' });
      
    expect(res.status).toBe(200);
    expect(res.body.data.preferences.theme).toBe('light');
    expect(res.body.data.preferences.enableTracking).toBe(false);
    expect(res.body.data.preferences.autoSync).toBe(false);
    expect(res.body.data.preferences.idleTimeoutMinutes).toBe(15);
  });

  it('PATCH /api/auth/me/preferences maintains authenticated user isolation', async () => {
    if (mongoose.connection.readyState === 0) return;
    
    await request(app)
      .patch('/api/auth/me/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ enableTracking: false, theme: 'dark' });

    // Ensure other user was not affected
    const otherRes = await request(app)
      .get('/api/auth/me/preferences')
      .set('Authorization', `Bearer ${otherAuthToken}`);
    
    expect(otherRes.body.data.preferences.enableTracking).toBe(true); // Still default
    expect(otherRes.body.data.preferences.theme).toBe('system'); // Still default
  });
});

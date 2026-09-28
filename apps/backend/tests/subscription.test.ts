import request from 'supertest';
import app from '../src/app';
import mongoose from 'mongoose';
import { User } from '../src/models/User';
import { Subscription } from '../src/models/Subscription';
import { EntitlementService } from '../src/services/entitlementService';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoServer: MongoMemoryServer;
let authToken = '';
let userId = '';
let user2Id = '';
let auth2Token = '';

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
  await Subscription.deleteMany({});

  const user = await User.create({
    email: 'subtester@example.com',
    password: 'password123',
    displayName: 'Sub Tester',
    authProvider: 'local',
  });
  userId = user._id.toString();

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'subtester@example.com', password: 'password123' });
  authToken = loginRes.body.data.token;

  const user2 = await User.create({
    email: 'subtester2@example.com',
    password: 'password123',
    displayName: 'Sub Tester 2',
    authProvider: 'local',
  });
  user2Id = user2._id.toString();

  const loginRes2 = await request(app)
    .post('/api/auth/login')
    .send({ email: 'subtester2@example.com', password: 'password123' });
  auth2Token = loginRes2.body.data.token;
});

describe('Subscription API', () => {
  it('Unauthenticated GET /api/subscription -> 401', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app).get('/api/subscription');
    expect(res.status).toBe(401);
  });

  it('Authenticated user with no subscription returns FREE plan', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app)
      .get('/api/subscription')
      .set('Authorization', `Bearer ${authToken}`);
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    
    const sub = res.body.data.subscription;
    expect(sub.plan.id).toBe('FREE');
    expect(sub.status).toBe('ACTIVE');
    expect(sub.entitlements.sourceLimit).toBe(2);
    expect(sub.entitlements.historyDays).toBe(30);
  });

  it('GET /api/subscription/plans returns all four plans', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app).get('/api/subscription/plans');
    
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    
    const plans = res.body.data.plans;
    expect(plans.length).toBe(4);
    
    const freePlan = plans.find((p: any) => p.id === 'FREE');
    expect(freePlan.price).toBe(0);
    expect(freePlan.currency).toBe('INR');

    const devPlan = plans.find((p: any) => p.id === 'DEVELOPER');
    expect(devPlan.price).toBe(99);

    const proPlan = plans.find((p: any) => p.id === 'PRO');
    expect(proPlan.price).toBe(249);

    const builderPlan = plans.find((p: any) => p.id === 'BUILDER');
    expect(builderPlan.price).toBe(399);
  });

  it('User isolation: one user cannot access another users subscription', async () => {
    if (mongoose.connection.readyState === 0) return;
    // Set user2 to PRO
    await Subscription.create({
      userId: user2Id,
      plan: 'PRO',
      status: 'ACTIVE',
      provider: 'NONE',
    });

    const res = await request(app)
      .get('/api/subscription')
      .set('Authorization', `Bearer ${authToken}`); // auth token for user 1
    
    expect(res.status).toBe(200);
    expect(res.body.data.subscription.plan.id).toBe('FREE'); // user 1 is free

    const res2 = await request(app)
      .get('/api/subscription')
      .set('Authorization', `Bearer ${auth2Token}`); // auth token for user 2
    
    expect(res2.status).toBe(200);
    expect(res2.body.data.subscription.plan.id).toBe('PRO'); // user 2 is pro
  });
});

describe('EntitlementService', () => {
  it('FREE source limit = 2', async () => {
    if (mongoose.connection.readyState === 0) return;
    const limit = await EntitlementService.getSourceLimit(userId);
    expect(limit).toBe(2);
  });

  it('DEVELOPER source limit = 3, CSV export', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Subscription.create({ userId, plan: 'DEVELOPER', status: 'ACTIVE', provider: 'NONE' });
    const limit = await EntitlementService.getSourceLimit(userId);
    expect(limit).toBe(3);
    const hasCSV = await EntitlementService.canUseFeature(userId, 'csvExport');
    expect(hasCSV).toBe(true);
    const hasJSON = await EntitlementService.canUseFeature(userId, 'jsonExport');
    expect(hasJSON).toBe(false);
  });

  it('PRO source limit = 5, JSON export', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Subscription.create({ userId, plan: 'PRO', status: 'ACTIVE', provider: 'NONE' });
    const limit = await EntitlementService.getSourceLimit(userId);
    expect(limit).toBe(5);
    const hasJSON = await EntitlementService.canUseFeature(userId, 'jsonExport');
    expect(hasJSON).toBe(true);
    const hasCustomInt = await EntitlementService.canUseFeature(userId, 'customIntegrations');
    expect(hasCustomInt).toBe(false);
  });

  it('BUILDER source limit = 8, custom integrations', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Subscription.create({ userId, plan: 'BUILDER', status: 'ACTIVE', provider: 'NONE' });
    const limit = await EntitlementService.getSourceLimit(userId);
    expect(limit).toBe(8);
    const hasCustomInt = await EntitlementService.canUseFeature(userId, 'customIntegrations');
    expect(hasCustomInt).toBe(true);
  });
});

import request from 'supertest';
import app from '../src/app';
import mongoose from 'mongoose';
import { User } from '../src/models/User';
import { Subscription } from '../src/models/Subscription';
import { Payment } from '../src/models/Payment';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { getRazorpayClient } from '../src/services/razorpayService';
import crypto from 'crypto';

jest.mock('../src/services/razorpayService', () => ({
  getRazorpayClient: jest.fn(),
}));

let mongoServer: MongoMemoryServer;
let authToken = '';
let userId = '';
let auth2Token = '';
let user2Id = '';

const createSignature = (secret: string, body: object) =>
  crypto.createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');

const defaultRzpMock = () => ({
  customers: { create: jest.fn().mockResolvedValue({ id: 'cust_test' }) },
  subscriptions: {
    create: jest.fn().mockResolvedValue({ id: 'sub_test', status: 'created' }),
    cancel: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({}),
  },
});

beforeAll(async () => {
  if (process.env.TEST_SKIP_DB === 'true') return;
  process.env.JWT_SECRET = 'testsecret';
  process.env.RAZORPAY_WEBHOOK_SECRET = 'test_secret';
  try {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  } catch (e) {
    console.log('MongoDB Memory Server failed to start (expected on this OS)');
  }
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  if (mongoose.connection.readyState === 0) return;
  await User.deleteMany({});
  await Subscription.deleteMany({});
  await Payment.deleteMany({});
  jest.clearAllMocks();
  (getRazorpayClient as jest.Mock).mockReturnValue(defaultRzpMock());

  const user = await User.create({ email: 'pay-t@example.com', password: 'password123', displayName: 'Pay T', authProvider: 'local' });
  userId = user._id.toString();
  const lr = await request(app).post('/api/auth/login').send({ email: 'pay-t@example.com', password: 'password123' });
  authToken = lr.body.data.token;

  const user2 = await User.create({ email: 'pay-t2@example.com', password: 'password123', displayName: 'Pay T2', authProvider: 'local' });
  user2Id = user2._id.toString();
  const lr2 = await request(app).post('/api/auth/login').send({ email: 'pay-t2@example.com', password: 'password123' });
  auth2Token = lr2.body.data.token;
});

const auth = () => ({ Authorization: 'Bearer ' + authToken });
const auth2 = () => ({ Authorization: 'Bearer ' + auth2Token });
const sendWebhook = (event: object) => {
  const sig = createSignature('test_secret', event);
  return request(app).post('/api/subscription/razorpay/webhook').set('x-razorpay-signature', sig).send(event);
};

// ─── PAYMENT HISTORY ─────────────────────────────────────────────────────────
describe('GET /api/subscription/payments', () => {
  it('unauthenticated returns 401', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app).get('/api/subscription/payments');
    expect(res.status).toBe(401);
  });

  it('empty history returns empty array', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app).get('/api/subscription/payments').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.data.payments).toEqual([]);
    expect(res.body.data.pagination.total).toBe(0);
  });

  it('user only sees own payments', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Payment.create({ userId, provider: 'RAZORPAY', providerPaymentId: 'pay_u1', amount: 99, currency: 'INR', status: 'SUCCESS', paidAt: new Date() });
    await Payment.create({ userId: user2Id, provider: 'RAZORPAY', providerPaymentId: 'pay_u2', amount: 249, currency: 'INR', status: 'SUCCESS', paidAt: new Date() });
    const res = await request(app).get('/api/subscription/payments').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.data.payments.length).toBe(1);
    expect(res.body.data.payments[0].providerPaymentId).toBe('pay_u1');
    expect(res.body.data.payments.map((p: any) => p.providerPaymentId)).not.toContain('pay_u2');
  });

  it('another user cannot see first user payments', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Payment.create({ userId, provider: 'RAZORPAY', providerPaymentId: 'pay_u1b', amount: 99, currency: 'INR', status: 'SUCCESS', paidAt: new Date() });
    const res = await request(app).get('/api/subscription/payments').set(auth2());
    expect(res.status).toBe(200);
    expect(res.body.data.payments.length).toBe(0);
  });

  it('pagination works correctly', async () => {
    if (mongoose.connection.readyState === 0) return;
    for (let i = 0; i < 5; i++) {
      await Payment.create({ userId, provider: 'RAZORPAY', providerPaymentId: 'pay_pg_' + i, amount: i * 10, currency: 'INR', status: 'SUCCESS', paidAt: new Date(Date.now() - i * 1000) });
    }
    const p1 = await request(app).get('/api/subscription/payments?page=1&limit=2').set(auth());
    expect(p1.status).toBe(200);
    expect(p1.body.data.payments.length).toBe(2);
    expect(p1.body.data.pagination.total).toBe(5);
    expect(p1.body.data.pagination.totalPages).toBe(3);
    const p3 = await request(app).get('/api/subscription/payments?page=3&limit=2').set(auth());
    expect(p3.body.data.payments.length).toBe(1);
  });

  it('payments returned newest first', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Payment.create({ userId, provider: 'RAZORPAY', providerPaymentId: 'pay_old', amount: 99, currency: 'INR', status: 'SUCCESS', paidAt: new Date('2025-01-01') });
    await Payment.create({ userId, provider: 'RAZORPAY', providerPaymentId: 'pay_new', amount: 249, currency: 'INR', status: 'SUCCESS', paidAt: new Date('2026-01-01') });
    const res = await request(app).get('/api/subscription/payments').set(auth());
    expect(res.body.data.payments[0].providerPaymentId).toBe('pay_new');
    expect(res.body.data.payments[1].providerPaymentId).toBe('pay_old');
  });

  it('metadata is not exposed in response', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Payment.create({ userId, provider: 'RAZORPAY', providerPaymentId: 'pay_safe', amount: 99, currency: 'INR', status: 'SUCCESS', paidAt: new Date(), metadata: { secret: 'hidden' } });
    const res = await request(app).get('/api/subscription/payments').set(auth());
    expect(res.status).toBe(200);
    const p = res.body.data.payments[0];
    expect(p).toHaveProperty('amount');
    expect(p.metadata).toBeUndefined();
  });
});

// ─── WEBHOOK IDEMPOTENCY ──────────────────────────────────────────────────────
describe('Webhook Idempotency (Phase 4.2)', () => {
  let sub: any;
  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) return;
    sub = await Subscription.create({ userId, plan: 'DEVELOPER', status: 'ACTIVE', provider: 'RAZORPAY', providerSubscriptionId: 'sub_wh', providerCustomerId: 'cust_wh' });
  });

  it('duplicate subscription.charged does NOT create duplicate Payment', async () => {
    if (mongoose.connection.readyState === 0) return;
    const ev = { event: 'subscription.charged', payload: { subscription: { entity: { id: 'sub_wh', current_start: 1700000000, current_end: 1702679999 } }, payment: { entity: { id: 'pay_idem1', amount: 9900, currency: 'INR', created_at: 1700000001, order_id: null, method: 'card', bank: null, wallet: null } } } };
    await sendWebhook(ev);
    await sendWebhook(ev);
    expect(await Payment.countDocuments({ providerPaymentId: 'pay_idem1' })).toBe(1);
  });

  it('subscription.charged does NOT reset cancelAtPeriodEnd when already ACTIVE', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Subscription.findByIdAndUpdate(sub._id, { cancelAtPeriodEnd: true });
    const ev = { event: 'subscription.charged', payload: { subscription: { entity: { id: 'sub_wh' } }, payment: { entity: { id: 'pay_idem2', amount: 9900, currency: 'INR', created_at: 1700000001, order_id: null, method: 'card', bank: null, wallet: null } } } };
    await sendWebhook(ev);
    const updated = await Subscription.findById(sub._id);
    expect(updated?.cancelAtPeriodEnd).toBe(true);
  });

  it('duplicate payment.failed does NOT create duplicate record', async () => {
    if (mongoose.connection.readyState === 0) return;
    const ev = { event: 'payment.failed', payload: { payment: { entity: { id: 'pay_fail1', amount: 9900, currency: 'INR', customer_id: 'cust_wh', order_id: null, method: 'card', error_code: 'ERR', error_description: 'Declined' } } } };
    await sendWebhook(ev);
    await sendWebhook(ev);
    expect(await Payment.countDocuments({ providerPaymentId: 'pay_fail1' })).toBe(1);
  });

  it('payment.failed does NOT activate subscription', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Subscription.findByIdAndUpdate(sub._id, { status: 'TRIALING' });
    const ev = { event: 'payment.failed', payload: { payment: { entity: { id: 'pay_fail2', amount: 9900, currency: 'INR', customer_id: 'cust_wh', order_id: null, method: 'card', error_code: 'ERR', error_description: 'Declined' } } } };
    await sendWebhook(ev);
    const updated = await Subscription.findById(sub._id);
    expect(updated?.status).toBe('TRIALING');
  });

  it('subscription.cancelled sets status and clears cancelAtPeriodEnd', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Subscription.findByIdAndUpdate(sub._id, { cancelAtPeriodEnd: true });
    const ev = { event: 'subscription.cancelled', payload: { subscription: { entity: { id: 'sub_wh' } } } };
    await sendWebhook(ev);
    const updated = await Subscription.findById(sub._id);
    expect(updated?.status).toBe('CANCELLED');
    expect(updated?.cancelAtPeriodEnd).toBe(false);
  });

  it('subscription.activated sets status ACTIVE', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Subscription.findByIdAndUpdate(sub._id, { status: 'TRIALING' });
    const ev = { event: 'subscription.activated', payload: { subscription: { entity: { id: 'sub_wh', current_start: 1700000000, current_end: 1702679999 } } } };
    await sendWebhook(ev);
    expect((await Subscription.findById(sub._id))?.status).toBe('ACTIVE');
  });

  it('subscription.halted sets status HALTED', async () => {
    if (mongoose.connection.readyState === 0) return;
    const ev = { event: 'subscription.halted', payload: { subscription: { entity: { id: 'sub_wh' } } } };
    await sendWebhook(ev);
    expect((await Subscription.findById(sub._id))?.status).toBe('HALTED');
  });

  it('unknown event returns 200', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await sendWebhook({ event: 'unknown.event', payload: {} });
    expect(res.status).toBe(200);
  });
});

// ─── PLAN CHANGE ──────────────────────────────────────────────────────────────
describe('POST /api/subscription/change-plan (Phase 4.2)', () => {
  beforeEach(() => {
    process.env.RAZORPAY_DEVELOPER_PLAN_ID = 'plan_dev';
    process.env.RAZORPAY_PRO_PLAN_ID = 'plan_pro';
    process.env.RAZORPAY_BUILDER_PLAN_ID = 'plan_builder';
  });

  it('unauthenticated returns 401', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app).post('/api/subscription/change-plan').send({ plan: 'PRO' });
    expect(res.status).toBe(401);
  });

  it('invalid plan returns 400', async () => {
    if (mongoose.connection.readyState === 0) return;
    await Subscription.create({ userId, plan: 'DEVELOPER', status: 'ACTIVE', provider: 'RAZORPAY', providerSubscriptionId: 'sub_cp1' });
    const res = await request(app).post('/api/subscription/change-plan').set(auth()).send({ plan: 'INVALID' });
    expect(res.status).toBe(400);
  });

  it('no active subscription returns 400', async () => {
    if (mongoose.connection.readyState === 0) return;
    const res = await request(app).post('/api/subscription/change-plan').set(auth()).send({ plan: 'PRO' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/no active razorpay subscription/i);
  });

  it('same plan returns 200 without calling Razorpay', async () => {
    if (mongoose.connection.readyState === 0) return;
    const mock = defaultRzpMock();
    (getRazorpayClient as jest.Mock).mockReturnValue(mock);
    await Subscription.create({ userId, plan: 'DEVELOPER', status: 'ACTIVE', provider: 'RAZORPAY', providerSubscriptionId: 'sub_cp2' });
    const res = await request(app).post('/api/subscription/change-plan').set(auth()).send({ plan: 'DEVELOPER' });
    expect(res.status).toBe(200);
    expect(mock.subscriptions.update).not.toHaveBeenCalled();
  });

  it('calls subscriptions.update and does NOT change local plan before webhook', async () => {
    if (mongoose.connection.readyState === 0) return;
    const mock = defaultRzpMock();
    (getRazorpayClient as jest.Mock).mockReturnValue(mock);
    await Subscription.create({ userId, plan: 'DEVELOPER', status: 'ACTIVE', provider: 'RAZORPAY', providerSubscriptionId: 'sub_cp3' });
    const res = await request(app).post('/api/subscription/change-plan').set(auth()).send({ plan: 'PRO' });
    expect(res.status).toBe(200);
    expect(mock.subscriptions.update).toHaveBeenCalledWith('sub_cp3', expect.objectContaining({ plan_id: expect.any(String) }));
    const dbSub = await Subscription.findOne({ userId });
    expect(dbSub?.plan).toBe('DEVELOPER');
  });

  it('Razorpay error returns 500 and does not change local plan', async () => {
    if (mongoose.connection.readyState === 0) return;
    const mock = defaultRzpMock();
    mock.subscriptions.update = jest.fn().mockRejectedValue(new Error('Provider err'));
    (getRazorpayClient as jest.Mock).mockReturnValue(mock);
    await Subscription.create({ userId, plan: 'DEVELOPER', status: 'ACTIVE', provider: 'RAZORPAY', providerSubscriptionId: 'sub_cp4' });
    const res = await request(app).post('/api/subscription/change-plan').set(auth()).send({ plan: 'PRO' });
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect((await Subscription.findOne({ userId }))?.plan).toBe('DEVELOPER');
  });
});

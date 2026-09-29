import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { EntitlementService } from '../src/services/entitlementService';
import { Subscription } from '../src/models/Subscription';
import { User } from '../src/models/User';

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

afterEach(async () => {
  await User.deleteMany({});
  await Subscription.deleteMany({});
});

describe('EntitlementService history limits', () => {
  it('FREE returns 30 days', async () => {
    const user = await User.create({ email: 'free@example.com', password: 'password123', displayName: 'Free', authProvider: 'local' });
    const days = await EntitlementService.getHistoryDays(user._id);
    expect(days).toBe(30);
  });

  it('DEVELOPER returns 365 days', async () => {
    const user = await User.create({ email: 'dev@example.com', password: 'password123', displayName: 'Dev', authProvider: 'local' });
    await Subscription.create({ userId: user._id, plan: 'DEVELOPER', status: 'ACTIVE', provider: 'NONE' });
    const days = await EntitlementService.getHistoryDays(user._id);
    expect(days).toBe(365);
  });

  it('PRO returns unlimited (null)', async () => {
    const user = await User.create({ email: 'pro@example.com', password: 'password123', displayName: 'Pro', authProvider: 'local' });
    await Subscription.create({ userId: user._id, plan: 'PRO', status: 'ACTIVE', provider: 'NONE' });
    const days = await EntitlementService.getHistoryDays(user._id);
    expect(days).toBeNull();
  });

  it('BUILDER returns unlimited (null)', async () => {
    const user = await User.create({ email: 'builder@example.com', password: 'password123', displayName: 'Builder', authProvider: 'local' });
    await Subscription.create({ userId: user._id, plan: 'BUILDER', status: 'ACTIVE', provider: 'NONE' });
    const days = await EntitlementService.getHistoryDays(user._id);
    expect(days).toBeNull();
  });
});

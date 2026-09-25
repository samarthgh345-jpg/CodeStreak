import mongoose from 'mongoose';
import { connectTestDb, closeTestDb } from './testDb';
import { User, IUser } from '../src/models/User';

jest.setTimeout(120000);

// ─── Lifecycle ────────────────────────────────────────────────────────────────

beforeAll(async () => {
  await connectTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

afterEach(async () => {
  if (mongoose.connection.readyState === 1) {
    await User.deleteMany({});
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

const validUser = () => ({
  email: 'test@example.com',
  password: 'correct-horse-battery',
  displayName: 'Test User',
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('User Model', () => {
  // 1. Basic creation
  test('creates a user successfully with valid fields', async () => {
    const user = await User.create(validUser());

    expect(user._id).toBeDefined();
    expect(user.email).toBe('test@example.com');
    expect(user.displayName).toBe('Test User');
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.updatedAt).toBeInstanceOf(Date);
  });

  // 2. Plaintext password is never stored
  test('does NOT store the plaintext password in the database', async () => {
    const plaintext = 'correct-horse-battery';
    await User.create({ ...validUser(), password: plaintext });

    // Explicitly request the password field (normally excluded)
    const stored = await User.findOne({ email: 'test@example.com' }).select('+password');
    expect(stored).not.toBeNull();
    expect(stored!.password).not.toBe(plaintext);
  });

  // 3. Stored password is a valid bcrypt hash
  test('stores a bcrypt hash (starts with $2b$) instead of the original value', async () => {
    await User.create(validUser());

    const stored = await User.findOne({ email: 'test@example.com' }).select('+password');
    expect(stored!.password).toMatch(/^\$2[ab]\$12\$/);
  });

  // 4. comparePassword returns true for correct password
  test('comparePassword returns true for the correct password', async () => {
    const plaintext = 'correct-horse-battery';
    await User.create({ ...validUser(), password: plaintext });

    const user = await User.findOne({ email: 'test@example.com' }).select('+password') as IUser;
    const result = await user.comparePassword(plaintext);
    expect(result).toBe(true);
  });

  // 5. comparePassword returns false for wrong password
  test('comparePassword returns false for the wrong password', async () => {
    await User.create(validUser());

    const user = await User.findOne({ email: 'test@example.com' }).select('+password') as IUser;
    const result = await user.comparePassword('wrong-password-xyz');
    expect(result).toBe(false);
  });

  // 6. Saving without changing password does not double-hash
  test('does NOT re-hash the password when an unrelated field is saved', async () => {
    const plaintext = 'correct-horse-battery';
    const user = await User.create({ ...validUser(), password: plaintext });

    // Retrieve the hash after first save
    const afterCreate = await User.findOne({ email: 'test@example.com' }).select('+password') as IUser;
    const firstHash = afterCreate.password;

    // Update an unrelated field and save
    afterCreate.displayName = 'Updated Name';
    await afterCreate.save();

    // Retrieve again and compare hashes
    const afterSave = await User.findOne({ email: 'test@example.com' }).select('+password') as IUser;
    expect(afterSave.password).toBe(firstHash);

    // And the correct password still validates
    const stillValid = await afterSave.comparePassword(plaintext);
    expect(stillValid).toBe(true);
  });

  // 7. Password is NOT exposed in normal JSON output
  test('does not expose the password hash in toJSON() output', async () => {
    await User.create(validUser());

    // Normal query — no explicit .select('+password')
    const user = await User.findOne({ email: 'test@example.com' });
    expect(user).not.toBeNull();

    const json = user!.toJSON();
    expect(json).not.toHaveProperty('password');

    // Also verify it is absent from JSON.stringify
    const jsonStr = JSON.stringify(user);
    expect(jsonStr).not.toContain('password');
    expect(jsonStr).not.toContain('$2b$');
  });

  // Extra: password is also stripped when explicitly selected but then serialised
  test('toJSON transform strips password even when it was selected', async () => {
    await User.create(validUser());

    const user = await User.findOne({ email: 'test@example.com' }).select('+password');
    expect(user!.password).toBeDefined(); // confirm it was fetched
    const json = user!.toJSON();
    expect(json).not.toHaveProperty('password');
  });

  // 8. Duplicate email is rejected
  test('rejects a duplicate email with a unique constraint error', async () => {
    await User.create(validUser());

    await expect(
      User.create({ email: 'test@example.com', password: 'another-password-123' })
    ).rejects.toThrow();
  });

  // Bonus: email is normalised to lowercase
  test('stores email in lowercase regardless of input casing', async () => {
    await User.create({ ...validUser(), email: 'User@Example.COM' });

    const stored = await User.findOne({ email: 'user@example.com' });
    expect(stored).not.toBeNull();
    expect(stored!.email).toBe('user@example.com');
  });

  // Bonus: invalid email format is rejected
  test('rejects an invalid email format', async () => {
    await expect(
      User.create({ email: 'not-an-email', password: 'valid-password-123' })
    ).rejects.toThrow();
  });

  // Bonus: displayName max length is enforced
  test('rejects a displayName that exceeds 100 characters', async () => {
    await expect(
      User.create({ ...validUser(), displayName: 'x'.repeat(101) })
    ).rejects.toThrow();
  });
});

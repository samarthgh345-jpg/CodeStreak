import jwt from 'jsonwebtoken';
import { signToken, verifyToken, JwtPayload } from '../src/utils/jwt';

// ─── Test secret setup ────────────────────────────────────────────────────────
// Set a known secret for the duration of these tests.
// Never use this value outside of testing.
const TEST_SECRET = 'test-only-secret-do-not-use-in-production-abc123xyz';
const TEST_PAYLOAD: JwtPayload = {
  userId: 'user-abc-123',
  email: 'tester@example.com',
};

beforeEach(() => {
  process.env.JWT_SECRET = TEST_SECRET;
  process.env.JWT_EXPIRES_IN = '7d';
});

afterEach(() => {
  delete process.env.JWT_SECRET;
  delete process.env.JWT_EXPIRES_IN;
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('JWT Utility', () => {
  // 1. signToken creates a token
  test('signToken() returns a non-empty JWT string', () => {
    const token = signToken(TEST_PAYLOAD);

    expect(typeof token).toBe('string');
    expect(token.trim()).not.toBe('');
    // A JWT always has exactly three base64url segments separated by dots
    expect(token.split('.').length).toBe(3);
  });

  // 2. verifyToken succeeds for a valid token
  test('verifyToken() successfully verifies a token signed by signToken()', () => {
    const token = signToken(TEST_PAYLOAD);
    const result = verifyToken(token);

    expect(result).toBeDefined();
  });

  // 3. Verified payload contains expected userId
  test('verified payload contains the correct userId', () => {
    const token = signToken(TEST_PAYLOAD);
    const result = verifyToken(token);

    expect(result.userId).toBe(TEST_PAYLOAD.userId);
  });

  // 4. Verified payload contains expected email
  test('verified payload contains the correct email', () => {
    const token = signToken(TEST_PAYLOAD);
    const result = verifyToken(token);

    expect(result.email).toBe(TEST_PAYLOAD.email);
  });

  // 5. Invalid / tampered token is rejected
  test('verifyToken() throws on a tampered token', () => {
    const token = signToken(TEST_PAYLOAD);

    // Corrupt the signature (last segment)
    const parts = token.split('.');
    parts[2] = parts[2].split('').reverse().join(''); // flip the signature
    const tampered = parts.join('.');

    expect(() => verifyToken(tampered)).toThrow();
  });

  test('verifyToken() throws on a token signed with a different secret', () => {
    // Sign with a different secret
    const foreignToken = jwt.sign(
      { userId: 'attacker', email: 'evil@example.com' },
      'a-completely-different-secret',
      { expiresIn: '7d' }
    );

    expect(() => verifyToken(foreignToken)).toThrow();
  });

  // 6. Expired token is rejected
  test('verifyToken() throws on an expired token', () => {
    // Sign a token that expired 1 second ago using the same test secret.
    // We do NOT change the production JWT_EXPIRES_IN env var —
    // instead we call jwt.sign() directly with a test-only short expiry.
    const expiredToken = jwt.sign(
      { userId: 'user-abc-123', email: 'tester@example.com' },
      TEST_SECRET,
      { expiresIn: -1 } // already expired
    );

    expect(() => verifyToken(expiredToken)).toThrow();
  });

  // 7. Token with missing required payload fields is rejected
  test('verifyToken() throws when token is missing userId', () => {
    const noUserId = jwt.sign(
      { email: 'tester@example.com' }, // userId absent
      TEST_SECRET,
      { expiresIn: '7d' }
    );

    expect(() => verifyToken(noUserId)).toThrow('malformed');
  });

  test('verifyToken() throws when token is missing email', () => {
    const noEmail = jwt.sign(
      { userId: 'user-abc-123' }, // email absent
      TEST_SECRET,
      { expiresIn: '7d' }
    );

    expect(() => verifyToken(noEmail)).toThrow('malformed');
  });

  // Edge: signToken throws when JWT_SECRET is not set
  test('signToken() throws when JWT_SECRET is missing from environment', () => {
    delete process.env.JWT_SECRET;

    expect(() => signToken(TEST_PAYLOAD)).toThrow('JWT_SECRET');
  });

  // Edge: verifyToken throws when JWT_SECRET is not set
  test('verifyToken() throws when JWT_SECRET is missing from environment', () => {
    const token = signToken(TEST_PAYLOAD); // sign while secret is set
    delete process.env.JWT_SECRET;        // then remove it before verify

    expect(() => verifyToken(token)).toThrow('JWT_SECRET');
  });

  // Edge: payload iat and exp are present in verified result
  test('verified result includes standard iat and exp numeric claims', () => {
    const token = signToken(TEST_PAYLOAD);
    const result = verifyToken(token);

    expect(typeof result.iat).toBe('number');
    expect(typeof result.exp).toBe('number');
    expect(result.exp).toBeGreaterThan(result.iat);
  });
});

import request from 'supertest';
import express, { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { requireAuth } from '../src/middleware/authMiddleware';
import { signToken } from '../src/utils/jwt';

// ─── Test configuration ───────────────────────────────────────────────────────

const TEST_SECRET = 'auth-middleware-test-secret-do-not-use-in-production-xyz';
const TEST_PAYLOAD = { userId: 'user-mid-001', email: 'middleware@example.com' };

beforeEach(() => {
  process.env.JWT_SECRET = TEST_SECRET;
  process.env.JWT_EXPIRES_IN = '7d';
});

afterEach(() => {
  delete process.env.JWT_SECRET;
  delete process.env.JWT_EXPIRES_IN;
});

// ─── Minimal test app ─────────────────────────────────────────────────────────
//
// A lightweight Express instance used only for middleware testing.
// No database connection is needed — these are pure HTTP / middleware tests.

function buildTestApp() {
  const app = express();
  app.use(express.json());

  // Protected endpoint — only reachable with a valid JWT
  app.get('/protected', requireAuth, (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      user: req.user,
    });
  });

  return app;
}

const app = buildTestApp();

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('requireAuth middleware', () => {

  // 1. Missing Authorization header → 401
  test('returns 401 when Authorization header is missing', async () => {
    const res = await request(app).get('/protected');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBeDefined();
  });

  // 2. Authorization header without Bearer token → 401
  test('returns 401 when Authorization header has no token value', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer');   // scheme present, token missing

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 3. Wrong authorization scheme → 401
  test('returns 401 when scheme is not Bearer (e.g. Basic)', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Basic dXNlcjpwYXNz');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 4. Malformed JWT (random string, not a JWT) → 401
  test('returns 401 for a malformed JWT string', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer this.is.not.a.real.jwt.at.all');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 5. Tampered JWT (valid structure, corrupted signature) → 401
  test('returns 401 for a tampered JWT', async () => {
    const token = signToken(TEST_PAYLOAD);
    const parts = token.split('.');
    // Reverse the signature segment to corrupt it
    parts[2] = parts[2].split('').reverse().join('');
    const tampered = parts.join('.');

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${tampered}`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 6. Expired JWT → 401
  test('returns 401 for an expired JWT', async () => {
    // Sign directly with expiresIn:-1 so the token is already expired.
    // Production JWT_EXPIRES_IN is unchanged.
    const expiredToken = jwt.sign(
      { userId: TEST_PAYLOAD.userId, email: TEST_PAYLOAD.email },
      TEST_SECRET,
      { expiresIn: -1 }
    );

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 7. Valid JWT → request continues (200)
  test('calls next() and returns 200 for a valid JWT', async () => {
    const token = signToken(TEST_PAYLOAD);

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  // 8. Valid JWT attaches correct req.user.userId
  test('attaches the correct userId from the token payload', async () => {
    const token = signToken(TEST_PAYLOAD);

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.user.userId).toBe(TEST_PAYLOAD.userId);
  });

  // 9. Valid JWT attaches correct req.user.email
  test('attaches the correct email from the token payload', async () => {
    const token = signToken(TEST_PAYLOAD);

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.user.email).toBe(TEST_PAYLOAD.email);
  });

  // 10. JWT signed with a different secret → 401 (not just malformed — wrong secret)
  test('returns 401 for a JWT signed with an unknown secret', async () => {
    const foreignToken = jwt.sign(
      { userId: 'attacker', email: 'evil@example.com' },
      'completely-different-secret-attacker',
      { expiresIn: '7d' }
    );

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${foreignToken}`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 11. 401 response does NOT leak JWT error details
  test('401 error message does not expose token internals or expiry reason', async () => {
    const expiredToken = jwt.sign(
      { userId: TEST_PAYLOAD.userId, email: TEST_PAYLOAD.email },
      TEST_SECRET,
      { expiresIn: -1 }
    );

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    // Must NOT contain JWT-specific words in the public message
    const body = JSON.stringify(res.body);
    expect(body).not.toMatch(/expired/i);
    expect(body).not.toMatch(/signature/i);
    expect(body).not.toMatch(/malformed/i);
    expect(body).not.toMatch(/jwt_secret/i);
    expect(body).not.toMatch(/stack/i);
  });

  // 12. req.user does not contain a password field
  test('req.user attached by middleware does not contain a password field', async () => {
    const token = signToken(TEST_PAYLOAD);

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.user).not.toHaveProperty('password');
    expect(res.body.user).toHaveProperty('userId');
    expect(res.body.user).toHaveProperty('email');
  });

  // 13. Authorization header with extra spaces around token is handled safely
  test('returns 401 for an Authorization value with wrong number of parts', async () => {
    // Three parts: "Bearer token extra" — too many segments
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer token1 extra-garbage');

    expect(res.status).toBe(401);
  });
});

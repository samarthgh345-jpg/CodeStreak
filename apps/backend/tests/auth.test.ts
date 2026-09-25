import request from 'supertest';
import mongoose from 'mongoose';
import { connectTestDb, closeTestDb } from './testDb';
import app from '../src/app';
import { User } from '../src/models/User';
import { verifyToken } from '../src/utils/jwt';

jest.setTimeout(120000);

// ─── Lifecycle ────────────────────────────────────────────────────────────────

beforeAll(async () => {
  // Set a test JWT secret so signToken() works during login tests.
  process.env.JWT_SECRET = 'auth-test-jwt-secret-do-not-use-in-production-abc';
  process.env.JWT_EXPIRES_IN = '7d';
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

const REGISTER_URL = '/api/auth/register';

const validPayload = () => ({
  email: 'samarth@example.com',
  password: 'securePass1',
  displayName: 'Samarth',
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('POST /api/auth/register', () => {

  // 1. Valid registration returns 201
  test('returns 201 for a valid registration payload', async () => {
    const res = await request(app).post(REGISTER_URL).send(validPayload());

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
  });

  // 2. User is actually stored in MongoDB
  test('stores the new user in the database', async () => {
    await request(app).post(REGISTER_URL).send(validPayload());

    const user = await User.findOne({ email: 'samarth@example.com' });
    expect(user).not.toBeNull();
  });

  // 3. Stored password is a bcrypt hash, not plaintext
  test('stores a bcrypt hash instead of the plaintext password', async () => {
    await request(app).post(REGISTER_URL).send(validPayload());

    const user = await User.findOne({ email: 'samarth@example.com' }).select('+password');
    expect(user).not.toBeNull();
    expect(user!.password).not.toBe('securePass1');
    expect(user!.password).toMatch(/^\$2[ab]\$12\$/);
  });

  // 4. Response does not contain the password field at all
  test('response body does not contain a password field', async () => {
    const res = await request(app).post(REGISTER_URL).send(validPayload());

    expect(res.body).not.toHaveProperty('password');
    expect(res.body.data?.user).not.toHaveProperty('password');
  });

  // 5. Response does not contain the bcrypt hash
  test('response body does not contain the bcrypt hash string', async () => {
    const res = await request(app).post(REGISTER_URL).send(validPayload());

    const body = JSON.stringify(res.body);
    expect(body).not.toContain('$2b$');
    expect(body).not.toContain('$2a$');
  });

  // 6. Email is normalised to lowercase in response and DB
  test('normalises email to lowercase regardless of input casing', async () => {
    const res = await request(app)
      .post(REGISTER_URL)
      .send({ ...validPayload(), email: 'SAMARTH@EXAMPLE.COM' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('samarth@example.com');

    const stored = await User.findOne({ email: 'samarth@example.com' });
    expect(stored).not.toBeNull();
  });

  // 7. Invalid email format → 400 validation error
  test('returns 400 for an invalid email format', async () => {
    const res = await request(app)
      .post(REGISTER_URL)
      .send({ ...validPayload(), email: 'not-an-email' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Validation error');
  });

  // 8. Missing password → 400 validation error
  test('returns 400 when password is missing', async () => {
    const { password: _omit, ...noPassword } = validPayload();
    const res = await request(app).post(REGISTER_URL).send(noPassword);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Validation error');
  });

  // 9. Password shorter than 8 characters → 400 validation error
  test('returns 400 when password is shorter than 8 characters', async () => {
    const res = await request(app)
      .post(REGISTER_URL)
      .send({ ...validPayload(), password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Validation error');
  });

  // 10. Duplicate email → 409 conflict
  test('returns 409 when the email is already registered', async () => {
    await request(app).post(REGISTER_URL).send(validPayload());

    const duplicateRes = await request(app).post(REGISTER_URL).send(validPayload());

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.success).toBe(false);

    // Only one user should exist
    const count = await User.countDocuments({ email: 'samarth@example.com' });
    expect(count).toBe(1);
  });

  // 11. Optional displayName is included in the response
  test('includes displayName in the response when provided', async () => {
    const res = await request(app).post(REGISTER_URL).send(validPayload());

    expect(res.body.data.user.displayName).toBe('Samarth');
  });

  // 11b. Registration works without displayName
  test('succeeds when displayName is omitted', async () => {
    const { displayName: _omit, ...noDisplayName } = validPayload();
    const res = await request(app).post(REGISTER_URL).send(noDisplayName);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
  });

  // 12. Overly long displayName → 400 validation error
  test('returns 400 when displayName exceeds 100 characters', async () => {
    const res = await request(app)
      .post(REGISTER_URL)
      .send({ ...validPayload(), displayName: 'x'.repeat(101) });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Validation error');
  });

  // Extra: response shape contains expected fields
  test('response data.user contains id, email, and createdAt', async () => {
    const res = await request(app).post(REGISTER_URL).send(validPayload());

    expect(res.body.data.user).toHaveProperty('id');
    expect(res.body.data.user).toHaveProperty('email');
    expect(res.body.data.user).toHaveProperty('createdAt');
  });

  // Extra: missing email → 400 validation error
  test('returns 400 when email is missing', async () => {
    const { email: _omit, ...noEmail } = validPayload();
    const res = await request(app).post(REGISTER_URL).send(noEmail);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

// ───────────────────────────────────────────────────────────────────────────────
const LOGIN_URL = '/api/auth/login';

describe('POST /api/auth/login', () => {

  // Helper: register a fresh user before each login test.
  async function registerAndLogin(overrides?: Partial<ReturnType<typeof validPayload>>) {
    await request(app).post(REGISTER_URL).send(validPayload());
    return request(app)
      .post(LOGIN_URL)
      .send({ email: validPayload().email, password: validPayload().password, ...overrides });
  }

  // 1. Register then login successfully
  test('succeeds after a user has registered', async () => {
    const res = await registerAndLogin();
    expect(res.status).toBe(200);
  });

  // 2. Successful login returns 200
  test('returns 200 with success:true on valid credentials', async () => {
    const res = await registerAndLogin();
    expect(res.body.success).toBe(true);
  });

  // 3. Successful login returns a JWT token
  test('response includes a token string', async () => {
    const res = await registerAndLogin();
    expect(typeof res.body.data.token).toBe('string');
    expect(res.body.data.token.split('.').length).toBe(3); // JWT has 3 segments
  });

  // 4. Returned JWT can be verified using verifyToken()
  test('token can be verified with verifyToken()', async () => {
    const res = await registerAndLogin();
    const token = res.body.data.token;
    expect(() => verifyToken(token)).not.toThrow();
  });

  // 5. JWT contains correct userId
  test('verified JWT contains the correct userId', async () => {
    const res = await registerAndLogin();
    const payload = verifyToken(res.body.data.token);
    // Also confirm it matches what the response says
    expect(payload.userId).toBe(res.body.data.user.id);
  });

  // 6. JWT contains correct email
  test('verified JWT contains the correct email', async () => {
    const res = await registerAndLogin();
    const payload = verifyToken(res.body.data.token);
    expect(payload.email).toBe(validPayload().email);
  });

  // 7. Returned user contains safe fields
  test('response data.user contains id, email, and displayName', async () => {
    const res = await registerAndLogin();
    expect(res.body.data.user).toHaveProperty('id');
    expect(res.body.data.user).toHaveProperty('email');
    expect(res.body.data.user).toHaveProperty('displayName');
  });

  // 8. Response does not contain password field
  test('response does not contain a password field anywhere', async () => {
    const res = await registerAndLogin();
    expect(res.body.data.user).not.toHaveProperty('password');
  });

  // 9. Response does not contain the bcrypt hash
  test('response does not contain a bcrypt hash string', async () => {
    const res = await registerAndLogin();
    const body = JSON.stringify(res.body);
    expect(body).not.toContain('$2b$');
    expect(body).not.toContain('$2a$');
  });

  // 10. Wrong password → authentication failure
  test('returns 401 for a wrong password', async () => {
    await request(app).post(REGISTER_URL).send(validPayload());
    const res = await request(app)
      .post(LOGIN_URL)
      .send({ email: validPayload().email, password: 'wrong-password-xyz' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  // 11. Nonexistent email → same authentication failure
  test('returns 401 for an email that has never been registered', async () => {
    const res = await request(app)
      .post(LOGIN_URL)
      .send({ email: 'nobody@example.com', password: 'somepassword' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  // 12. Wrong password and nonexistent email return the SAME status and message
  test('wrong password and unknown email produce identical error responses', async () => {
    await request(app).post(REGISTER_URL).send(validPayload());

    const wrongPwd = await request(app)
      .post(LOGIN_URL)
      .send({ email: validPayload().email, password: 'wrong-pass' });

    const unknownEmail = await request(app)
      .post(LOGIN_URL)
      .send({ email: 'nobody@example.com', password: 'some-pass' });

    expect(wrongPwd.status).toBe(unknownEmail.status);
    expect(wrongPwd.body.error.message).toBe(unknownEmail.body.error.message);
  });

  // 13. Invalid email format → validation error
  test('returns 400 for an invalid email format', async () => {
    const res = await request(app)
      .post(LOGIN_URL)
      .send({ email: 'not-an-email', password: 'somepassword' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Validation error');
  });

  // 14. Missing password → validation error
  test('returns 400 when password is missing', async () => {
    const res = await request(app)
      .post(LOGIN_URL)
      .send({ email: 'samarth@example.com' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Validation error');
  });

  // 15. Email normalisation is consistent with registration
  test('accepts mixed-case email that matches a registered lowercase email', async () => {
    await request(app).post(REGISTER_URL).send(validPayload()); // registers samarth@example.com

    const res = await request(app)
      .post(LOGIN_URL)
      .send({ email: 'SAMARTH@EXAMPLE.COM', password: validPayload().password });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('samarth@example.com');
  });
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────

const ME_URL = '/api/auth/me';

describe('GET /api/auth/me', () => {

  // Helper: register + login, return { token, userId }
  async function registerAndGetToken() {
    await request(app).post(REGISTER_URL).send(validPayload());
    const loginRes = await request(app)
      .post(LOGIN_URL)
      .send({ email: validPayload().email, password: validPayload().password });
    return {
      token: loginRes.body.data.token as string,
      userId: loginRes.body.data.user.id as string,
    };
  }

  // 1. Valid JWT → 200
  test('returns 200 with a valid JWT', async () => {
    const { token } = await registerAndGetToken();
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  // 2. Valid JWT returns current user object
  test('returns a data.user object', async () => {
    const { token } = await registerAndGetToken();
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.data).toHaveProperty('user');
  });

  // 3. Returned user has correct id
  test('returned user has the correct id', async () => {
    const { token, userId } = await registerAndGetToken();
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.data.user.id).toBe(userId);
  });

  // 4. Returned user has correct email
  test('returned user has the correct email', async () => {
    const { token } = await registerAndGetToken();
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.data.user.email).toBe(validPayload().email);
  });

  // 5. Returned user has correct displayName
  test('returned user has the correct displayName', async () => {
    const { token } = await registerAndGetToken();
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.data.user.displayName).toBe(validPayload().displayName);
  });

  // 6. Password is not returned
  test('response does not contain a password field', async () => {
    const { token } = await registerAndGetToken();
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.data.user).not.toHaveProperty('password');
  });

  // 7. Password hash is not returned
  test('response does not contain a bcrypt hash string', async () => {
    const { token } = await registerAndGetToken();
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    const body = JSON.stringify(res.body);
    expect(body).not.toContain('$2b$');
    expect(body).not.toContain('$2a$');
  });

  // 8. Missing Authorization header → 401
  test('returns 401 when Authorization header is missing', async () => {
    const res = await request(app).get(ME_URL);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 9. Invalid JWT → 401
  test('returns 401 for a malformed JWT', async () => {
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', 'Bearer not.a.valid.token');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 10. Expired JWT → 401
  test('returns 401 for an expired JWT', async () => {
    const jwt = await import('jsonwebtoken');
    const expiredToken = jwt.default.sign(
      { userId: 'any-id', email: 'any@example.com' },
      process.env.JWT_SECRET!,
      { expiresIn: -1 }
    );

    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 11. Valid JWT for a deleted user → 404
  test('returns 404 when the user no longer exists in the database', async () => {
    const { token, userId } = await registerAndGetToken();

    // Delete the user from the DB after issuing the token
    await User.findByIdAndDelete(userId);

    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  // 12. /me queries by userId, not by JWT email — live DB profile is returned
  test('returns the live DB record, not stale JWT claims', async () => {
    const { token, userId } = await registerAndGetToken();

    // Mutate the email in the database after login (simulates a profile update)
    await User.findByIdAndUpdate(userId, { email: 'updated@example.com' });

    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    // /me must return the updated email from DB, not the one baked into the JWT
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('updated@example.com');
  });

  // 13. Response includes createdAt and updatedAt timestamps
  test('returned user includes createdAt and updatedAt timestamps', async () => {
    const { token } = await registerAndGetToken();
    const res = await request(app)
      .get(ME_URL)
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.data.user).toHaveProperty('createdAt');
    expect(res.body.data.user).toHaveProperty('updatedAt');
  });
});

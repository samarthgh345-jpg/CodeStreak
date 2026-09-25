import { createSessionSchema } from '../src/validators/sessionValidator';
import { registerSchema } from '../src/validators/authValidator';

describe('Security Validation Tests', () => {
  describe('Session Validator', () => {
    it('rejects negative duration', () => {
      const payload = {
        sessionId: 'abc',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        durationSeconds: -10,
      };
      const result = createSessionSchema.safeParse(payload);
      expect(result.success).toBe(false);
    });

    it('rejects duration exceeding 7 days', () => {
      const payload = {
        sessionId: 'abc',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        durationSeconds: 86400 * 8, // 8 days
      };
      const result = createSessionSchema.safeParse(payload);
      expect(result.success).toBe(false);
    });

    it('rejects excessively large session payloads (arrays)', () => {
      const payload = {
        sessionId: 'abc',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        durationSeconds: 10,
        languages: Array(101).fill('python'), // max is 100
      };
      const result = createSessionSchema.safeParse(payload);
      expect(result.success).toBe(false);
    });
  });

  describe('Auth Validator', () => {
    it('rejects excessively long emails', () => {
      const payload = {
        email: 'a'.repeat(250) + '@example.com', // > 255 chars
        password: 'password123',
      };
      const result = registerSchema.safeParse(payload);
      expect(result.success).toBe(false);
    });

    it('rejects excessively long passwords', () => {
      const payload = {
        email: 'test@example.com',
        password: 'a'.repeat(1025), // > 1024 chars
      };
      const result = registerSchema.safeParse(payload);
      expect(result.success).toBe(false);
    });
  });
});

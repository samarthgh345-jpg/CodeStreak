import request from 'supertest';
import app from '../src/app';

describe('GET /api/health', () => {
  test('returns 200 with ok status and database status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBeDefined();
    expect(res.body.timestamp).toBeDefined();
  });
});

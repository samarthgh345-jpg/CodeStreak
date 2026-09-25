import { SyncService } from '../src/SyncService';
import { Logger } from '../src/logger';
import * as http from 'http';
import * as vscode from 'vscode';

jest.mock('../src/logger', () => ({
  Logger: {
    info: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('http');

jest.mock('vscode', () => ({
  window: {
    showWarningMessage: jest.fn()
  }
}), { virtual: true });

describe('SyncService', () => {
  let syncService: SyncService;
  let mockStorage: any;
  let mockAuthService: any;
  let pendingSessions: any[];

  beforeEach(() => {
    jest.clearAllMocks();
    
    // We don't use FakeTimers here because it makes async/await loops with setTimeout tricky to test simply.
    // Instead we can spy on setTimeout if we want, or mock Math.pow to 0 for tests to speed them up.
    jest.spyOn(global, 'setTimeout').mockImplementation((cb: any) => {
      cb();
      return 0 as any;
    });

    pendingSessions = [
      { sessionId: 's1', projectName: 'TestProject', durationSeconds: 300 },
      { sessionId: 's2', projectName: 'TestProject2', durationSeconds: 200 }
    ];

    mockStorage = {
      get: jest.fn().mockImplementation((key) => key === 'codestreak_pending_sessions' ? [...pendingSessions] : null),
      update: jest.fn(),
    };

    mockAuthService = {
      getToken: jest.fn().mockResolvedValue('test-token'),
      isAuthenticated: jest.fn().mockResolvedValue(true),
      login: jest.fn(),
      logout: jest.fn()
    };

    syncService = new SyncService(mockStorage, 'http://localhost:3001', mockAuthService);
  });

  afterEach(() => {
    syncService.stop();
    jest.restoreAllMocks();
  });

  test('no token → no HTTP sync request is made and pending session remains queued', async () => {
    mockAuthService.getToken.mockResolvedValue(undefined);

    await (syncService as any).sync();

    expect(http.request).not.toHaveBeenCalled();
    expect(mockStorage.update).not.toHaveBeenCalled();
    const calls = (Logger.info as jest.Mock).mock.calls;
    expect(calls.some(call => call[0].includes('Authentication required'))).toBe(true);
  });

  test('authenticated sync uses Authorization header and correct single session payload', async () => {
    const requestedPayloads: any[] = [];
    
    (http.request as jest.Mock).mockImplementation((options, cb) => {
      expect(options.path).toBe('/api/sessions'); // Correct endpoint
      expect(options.headers['Authorization']).toBe('Bearer test-token');
      
      const mockReq = {
        on: jest.fn(),
        write: jest.fn((payload) => { requestedPayloads.push(JSON.parse(payload)); }),
        end: jest.fn(),
      };
      const mockRes = { statusCode: 200, on: jest.fn() };
      cb(mockRes);
      return mockReq;
    });

    await (syncService as any).sync();

    expect(http.request).toHaveBeenCalledTimes(2);
    
    // Sessions sent sequentially
    expect(requestedPayloads).toHaveLength(2);
    expect(requestedPayloads[0].sessionId).toBe('s1');
    expect(requestedPayloads[1].sessionId).toBe('s2');

    // Both succeeded, queue is cleared
    expect(mockStorage.update).toHaveBeenLastCalledWith('codestreak_pending_sessions', []);
  });

  test('backend returns 401 → sync aborts immediately, session remains queued', async () => {
    (http.request as jest.Mock).mockImplementation((options, cb) => {
      const mockRes = { statusCode: 401, on: jest.fn() };
      cb(mockRes);
      return { on: jest.fn(), write: jest.fn(), end: jest.fn() };
    });

    await (syncService as any).sync();

    // Only called once because it aborts on 401
    expect(http.request).toHaveBeenCalledTimes(1);
    
    // Storage update should not be called with empty array (nothing succeeded)
    expect(mockStorage.update).not.toHaveBeenCalled();
    
    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(expect.stringContaining('Authentication expired'));
  });

  test('backend returns 500 → retries bounded number of times then moves to next or stops', async () => {
    let attempts = 0;
    (http.request as jest.Mock).mockImplementation((options, cb) => {
      attempts++;
      const mockRes = { statusCode: 500, on: jest.fn() };
      cb(mockRes);
      return { on: jest.fn(), write: jest.fn(), end: jest.fn() };
    });

    await (syncService as any).sync();

    // 4 attempts for the first session, then it gives up and breaks out of the loop
    expect(attempts).toBe(4);
    expect(mockStorage.update).not.toHaveBeenCalled(); // No successful syncs
  });

  test('backend returns 400 → no retry, stops processing', async () => {
    let attempts = 0;
    (http.request as jest.Mock).mockImplementation((options, cb) => {
      attempts++;
      const mockRes = { statusCode: 400, on: jest.fn() };
      cb(mockRes);
      return { on: jest.fn(), write: jest.fn(), end: jest.fn() };
    });

    await (syncService as any).sync();

    // 1 attempt for the first session, it sees 400 and breaks (no retries)
    expect(attempts).toBe(1);
    expect(mockStorage.update).not.toHaveBeenCalled();
  });
  
  test('idempotent duplicate (409) is treated as success', async () => {
    (http.request as jest.Mock).mockImplementation((options, cb) => {
      const mockRes = { statusCode: 409, on: jest.fn() };
      cb(mockRes);
      return { on: jest.fn(), write: jest.fn(), end: jest.fn() };
    });

    await (syncService as any).sync();

    // Succeeded via 409, so processed both sessions
    expect(http.request).toHaveBeenCalledTimes(2);
    expect(mockStorage.update).toHaveBeenLastCalledWith('codestreak_pending_sessions', []);
  });
});

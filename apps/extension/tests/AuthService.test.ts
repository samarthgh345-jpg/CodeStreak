import { AuthService } from '../src/AuthService';
import { Logger } from '../src/logger';
import * as http from 'http';

// Mock the logger to ensure no sensitive data is logged
jest.mock('../src/logger', () => ({
  Logger: {
    info: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock http
jest.mock('http');

describe('AuthService', () => {
  let authService: AuthService;
  let mockSecretStorage: any;

  beforeEach(() => {
    // Clear mocks
    jest.clearAllMocks();

    // Mock VS Code SecretStorage
    const storage = new Map<string, string>();
    mockSecretStorage = {
      get: jest.fn(async (key: string) => storage.get(key)),
      store: jest.fn(async (key: string, value: string) => { storage.set(key, value); }),
      delete: jest.fn(async (key: string) => { storage.delete(key); }),
    };

    authService = new AuthService(mockSecretStorage, 'http://localhost:3001');
  });

  test('token initially absent', async () => {
    const isAuth = await authService.isAuthenticated();
    expect(isAuth).toBe(false);
    expect(await authService.getToken()).toBeUndefined();
  });

  test('successful token storage on valid login', async () => {
    // Setup http mock for successful login
    const mockReq = {
      on: jest.fn(),
      write: jest.fn(),
      end: jest.fn(),
    };
    
    // Simulate http response
    (http.request as jest.Mock).mockImplementation((options, cb) => {
      const mockRes = {
        statusCode: 200,
        on: jest.fn((event, handler) => {
          if (event === 'data') {
            handler(JSON.stringify({
              success: true,
              data: { token: 'mock-jwt-token' }
            }));
          }
          if (event === 'end') {
            handler();
          }
        }),
      };
      cb(mockRes);
      return mockReq;
    });

    const result = await authService.login('test@example.com', 'password123');
    
    expect(result.success).toBe(true);
    expect(mockSecretStorage.store).toHaveBeenCalledWith('codestreak.auth.token', 'mock-jwt-token');
    
    // Check that logger did not log password or token
    const calls = (Logger.info as jest.Mock).mock.calls;
    expect(calls.some(call => call[0].includes('password123'))).toBe(false);
    expect(calls.some(call => call[0].includes('mock-jwt-token'))).toBe(false);
  });

  test('token retrieval and authentication status', async () => {
    await mockSecretStorage.store('codestreak.auth.token', 'stored-token');
    
    expect(await authService.isAuthenticated()).toBe(true);
    expect(await authService.getToken()).toBe('stored-token');
  });

  test('logout removes token', async () => {
    await mockSecretStorage.store('codestreak.auth.token', 'stored-token');
    await authService.logout();
    
    expect(await authService.isAuthenticated()).toBe(false);
    expect(mockSecretStorage.delete).toHaveBeenCalledWith('codestreak.auth.token');
  });

  test('login failure does not store a token', async () => {
    const mockReq = {
      on: jest.fn(),
      write: jest.fn(),
      end: jest.fn(),
    };
    
    (http.request as jest.Mock).mockImplementation((options, cb) => {
      const mockRes = {
        statusCode: 401,
        on: jest.fn((event, handler) => {
          if (event === 'data') {
            handler(JSON.stringify({
              success: false,
              error: { message: 'Invalid email or password' }
            }));
          }
          if (event === 'end') {
            handler();
          }
        }),
      };
      cb(mockRes);
      return mockReq;
    });

    const result = await authService.login('test@example.com', 'wrongpassword');
    
    expect(result.success).toBe(false);
    expect(result.message).toBe('Invalid email or password');
    expect(mockSecretStorage.store).not.toHaveBeenCalled();
    
    // Password should never be sent to logs
    const calls = (Logger.info as jest.Mock).mock.calls;
    expect(calls.some(call => call[0].includes('wrongpassword'))).toBe(false);
  });
  
  test('network failure does not log credentials', async () => {
    const mockReq = {
      on: jest.fn((event, handler) => {
        if (event === 'error') {
          handler(new Error('ECONNREFUSED'));
        }
      }),
      write: jest.fn(),
      end: jest.fn(),
    };
    
    (http.request as jest.Mock).mockImplementation(() => mockReq);

    const result = await authService.login('test@example.com', 'secretpass');
    
    expect(result.success).toBe(false);
    expect(mockSecretStorage.store).not.toHaveBeenCalled();
    
    const calls = (Logger.info as jest.Mock).mock.calls;
    expect(calls.some(call => call[0].includes('secretpass'))).toBe(false);
  });
});

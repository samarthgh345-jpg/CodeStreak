import { SessionManager, StorageService } from './SessionManager';
import { ActivityEvent } from './types';

class MockStorage implements StorageService {
  private data = new Map<string, any>();
  
  get<T>(key: string): T | undefined {
    return this.data.get(key);
  }
  
  update(key: string, value: any): void {
    this.data.set(key, value);
  }
}

describe('Phase 2 Integration & Boundary Tests', () => {
  let storage: MockStorage;
  let manager: SessionManager;
  let uiStates: Array<{ mins: number; isActive?: boolean; pending: number }>;

  beforeEach(() => {
    storage = new MockStorage();
    uiStates = [];
    manager = new SessionManager(storage, (mins, isActive, pending) => {
      uiStates.push({ mins, isActive, pending: pending || 0 });
    }, 5);
  });

  afterEach(() => {
    manager.stop();
  });

  test('1. First coding activity starts a session and updates UI', () => {
    const start = 1000000;
    expect(manager.isSessionActive()).toBe(false);

    manager.handleActivity('edit', 'typescript', 'App.tsx', start, 'MyProject');

    expect(manager.isSessionActive()).toBe(true);
    expect(uiStates.length).toBeGreaterThan(0);
  });

  test('2 & 3. Continuous coding keeps same session alive and updates lastActivityAt', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'typescript', 'App.tsx', start, 'MyProject');
    manager.handleActivity('edit', 'typescript', 'App.tsx', start + 2 * 60 * 1000, 'MyProject');
    manager.handleActivity('save', 'typescript', 'App.tsx', start + 4 * 60 * 1000, 'MyProject');

    expect(manager.isSessionActive()).toBe(true);
    expect(manager.getActiveMinutes()).toBe(4);
  });

  test('6. Idle timer check automatically finalizes session when threshold is crossed', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'typescript', 'index.ts', start, 'MyProject');
    manager.handleActivity('edit', 'typescript', 'index.ts', start + 2 * 60 * 1000, 'MyProject');

    // Simulate idle check at start + 8 minutes (gap = 6 mins >= 5 mins threshold)
    manager.checkIdleState(start + 8 * 60 * 1000);

    // Session should now be finalized
    expect(manager.isSessionActive()).toBe(false);
    const pending = manager.getPendingSessions();
    expect(pending.length).toBe(1);
    expect(pending[0].projectName).toBe('MyProject');
    expect(pending[0].language).toBe('typescript');
  });

  test('7. Manual Stop Session finalizes active session', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'python', 'main.py', start, 'PyApp');
    manager.handleActivity('edit', 'python', 'main.py', start + 3 * 60 * 1000, 'PyApp');

    const session = manager.finalizeSession(start + 3 * 60 * 1000);

    expect(manager.isSessionActive()).toBe(false);
    expect(session).not.toBeNull();
    expect(session?.projectName).toBe('PyApp');
    expect(session?.language).toBe('python');

    const pending = manager.getPendingSessions();
    expect(pending.length).toBe(1);
  });

  test('8. Extension deactivation finalizes active session cleanly', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'cpp', 'server.cpp', start, 'C++Server');
    manager.handleActivity('save', 'cpp', 'server.cpp', start + 10 * 60 * 1000, 'C++Server');

    manager.finalizeSession(start + 10 * 60 * 1000);
    manager.stop();

    expect(manager.isSessionActive()).toBe(false);
    expect(manager.getPendingSessions().length).toBe(1);
  });

  test('9 & 10. Completed sessions are placed into local queue and coexist', () => {
    const start = 1000000;

    // Session 1
    manager.handleActivity('edit', 'typescript', 'a.ts', start, 'ProjA');
    manager.finalizeSession(start + 5 * 60 * 1000);

    // Session 2
    manager.handleActivity('edit', 'javascript', 'b.js', start + 10 * 60 * 1000, 'ProjB');
    manager.finalizeSession(start + 15 * 60 * 1000);

    const pending = manager.getPendingSessions();
    expect(pending.length).toBe(2);
    expect(pending[0].projectName).toBe('ProjA');
    expect(pending[1].projectName).toBe('ProjB');
  });

  test('11. Queue survives recreation of SessionManager state', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'rust', 'main.rs', start, 'RustApp');
    manager.finalizeSession(start + 5 * 60 * 1000);

    // Create a new instance using the same storage
    const newManager = new SessionManager(storage, () => {});
    expect(newManager.getPendingSessions().length).toBe(1);
    expect(newManager.getPendingSessions()[0].projectName).toBe('RustApp');
  });

  test('12. Privacy: Session object contains NO source code, document text, or absolute file paths', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'typescript', 'C:\\Users\\samar\\secret\\private.ts', start, 'SecretProject');
    const session = manager.finalizeSession(start + 2 * 60 * 1000);

    expect(session).not.toBeNull();
    const sessionStr = JSON.stringify(session);
    
    // Assert no private code fields exist
    expect(sessionStr).not.toContain('code');
    expect(sessionStr).not.toContain('content');
    expect(sessionStr).not.toContain('secret');
    expect(sessionStr).not.toContain('C:\\Users\\samar');
    expect((session as any).sourceCode).toBeUndefined();
    expect((session as any).documentText).toBeUndefined();
  });

  test('13. Queue order: Appending multiple completed sessions maintains exact [A, B, C] order', () => {
    const start = 1000000;

    manager.handleActivity('edit', 'ts', 'a.ts', start, 'ProjA');
    manager.finalizeSession(start + 1000); // Session A

    manager.handleActivity('edit', 'js', 'b.js', start + 10000, 'ProjB');
    manager.finalizeSession(start + 11000); // Session B

    manager.handleActivity('edit', 'py', 'c.py', start + 20000, 'ProjC');
    manager.finalizeSession(start + 21000); // Session C

    const queue = manager.getPendingSessions();
    expect(queue.length).toBe(3);
    expect(queue[0].projectName).toBe('ProjA');
    expect(queue[1].projectName).toBe('ProjB');
    expect(queue[2].projectName).toBe('ProjC');
  });

  test('14. Idle finalization duration is based on last real activity time', () => {
    const start = 1000000; // 09:00
    const lastActivity = start + 10 * 60 * 1000; // 09:10
    const timerCheckTime = start + 15 * 60 * 1000; // 09:15

    manager.handleActivity('edit', 'ts', 'main.ts', start, 'MyProj');
    manager.handleActivity('edit', 'ts', 'main.ts', lastActivity, 'MyProj');

    // Timer check at 09:15 notices 5m idle gap since 09:10
    manager.checkIdleState(timerCheckTime);

    const queue = manager.getPendingSessions();
    expect(queue.length).toBe(1);
    const session = queue[0];

    // endTime must be lastActivity (09:10), NOT timer check time (09:15)
    expect(new Date(session.endTime).getTime()).toBe(lastActivity);
    expect(session.durationSeconds).toBe(600); // 10 minutes = 600s
  });
});

import { SessionManager, StorageService } from './SessionManager';

class MockStorage implements StorageService {
  private data = new Map<string, any>();
  
  get<T>(key: string): T | undefined {
    return this.data.get(key);
  }
  
  update(key: string, value: any): void {
    this.data.set(key, value);
  }
}

describe('SessionManager Boundaries and Logic', () => {
  let storage: MockStorage;
  let manager: SessionManager;
  let uiUpdates: number[];

  beforeEach(() => {
    storage = new MockStorage();
    uiUpdates = [];
    manager = new SessionManager(storage, (mins) => uiUpdates.push(mins));
  });

  afterEach(() => {
    manager.stop(); // Clean up interval for jest
  });

  test('Continuous coding updates active duration (No idle)', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'ts', 'file.ts', start); // 10:00
    manager.handleActivity('edit', 'ts', 'file.ts', start + 3 * 60 * 1000); // 10:03

    // Gap is 3m < 5m => Active
    expect(manager.getActiveMinutes()).toBe(3);
    expect(manager.getIdleMinutes()).toBe(0);
  });

  test('Inactivity threshold is crossed (> 5 mins)', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'ts', 'file.ts', start); // 10:00
    manager.handleActivity('edit', 'ts', 'file.ts', start + 7 * 60 * 1000); // 10:07

    // Gap is 7m >= 5m => Idle
    expect(manager.getActiveMinutes()).toBe(0);
    expect(manager.getIdleMinutes()).toBe(7);
  });

  test('Boundary condition: exactly 5 minutes', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'ts', 'file.ts', start); // 10:00
    manager.handleActivity('edit', 'ts', 'file.ts', start + 5 * 60 * 1000); // 10:05

    // Gap is exactly 5m >= 5m => Idle
    expect(manager.getActiveMinutes()).toBe(0);
    expect(manager.getIdleMinutes()).toBe(5);
  });

  test('Boundary condition: just under 5 minutes', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'ts', 'file.ts', start); // 10:00
    manager.handleActivity('edit', 'ts', 'file.ts', start + 5 * 60 * 1000 - 1); // 10:04:59.999

    // Gap is 4m 59s < 5m => Active
    expect(manager.getActiveMinutes()).toBe(4); // 4m 59s is floored to 4
    expect(manager.getIdleMinutes()).toBe(0);
  });

  test('Computer sleep simulation (massive time gap)', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'ts', 'file.ts', start); // 10:00
    manager.handleActivity('edit', 'ts', 'file.ts', start + 2 * 60 * 60 * 1000); // 12:00

    // Gap is 2 hours => Idle
    expect(manager.getActiveMinutes()).toBe(0);
    expect(manager.getIdleMinutes()).toBe(120);
  });

  test('Resuming after idle correctly tracks active again', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'ts', 'file.ts', start); // 10:00
    manager.handleActivity('edit', 'ts', 'file.ts', start + 7 * 60 * 1000); // 10:07 (Idle 7m)
    manager.handleActivity('edit', 'ts', 'file.ts', start + 10 * 60 * 1000); // 10:10 (Active 3m)

    expect(manager.getActiveMinutes()).toBe(3);
    expect(manager.getIdleMinutes()).toBe(7);
  });

  test('Finalize session (VS Code shutdown) queues data properly', () => {
    const start = 1000000;
    manager.handleActivity('edit', 'ts', 'file.ts', start);
    manager.handleActivity('edit', 'ts', 'file.ts', start + 3 * 60 * 1000); // Active 3m
    
    // Close VS code 1 minute later
    manager.finalizeSession(start + 4 * 60 * 1000); 

    const pending = storage.get<any[]>('codestreak_pending_sessions');
    expect(pending?.length).toBe(1);
    
    const session = pending![0];
    expect(session.activeDuration).toBe(4 * 60 * 1000);
    expect(session.idleDuration).toBe(0);
  });
});

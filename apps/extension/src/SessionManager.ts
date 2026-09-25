import { CodeStreakSession } from './types';
import { Logger } from './logger';

export interface StorageService {
  get<T>(key: string): T | undefined;
  update(key: string, value: any): void;
}



export type UICallback = (activeMinutes: number, isActive?: boolean, pendingCount?: number) => void;

export class SessionManager {
  private idleThresholdMs: number = 5 * 60 * 1000; // Default 5 minutes
  private readonly HEARTBEAT_INTERVAL_MS = 60 * 1000; // 1 minute check

  private storage: StorageService;
  private updateUI: UICallback;

  private startTime: number | null = null;
  private lastActivityAt: number | null = null;
  private activeDuration: number = 0;
  private idleDuration: number = 0;

  private workspaceName: string | null = null;
  private projectName: string | null = null;
  private primaryLanguage: string | null = null;
  private languages: Set<string> = new Set();

  private heartbeatInterval: NodeJS.Timeout | null = null;

  constructor(storage: StorageService, updateUI: UICallback, idleThresholdMinutes: number = 5) {
    this.storage = storage;
    this.updateUI = updateUI;
    this.idleThresholdMs = idleThresholdMinutes * 60 * 1000;
  }

  public setIdleThresholdMinutes(minutes: number) {
    this.idleThresholdMs = minutes * 60 * 1000;
  }

  public handleActivity(
    type: 'edit' | 'save' | 'focus',
    languageId: string,
    fileName: string,
    now: number = Date.now(),
    workspaceName?: string
  ) {
    if (workspaceName) {
      this.workspaceName = workspaceName;
      this.projectName = workspaceName;
    }
    if (languageId && languageId !== 'plaintext') {
      this.languages.add(languageId);
      if (!this.primaryLanguage) {
        this.primaryLanguage = languageId;
      }
    }

    if (this.startTime === null) {
      this.startNewSession(now);
      return;
    }

    if (this.lastActivityAt === null) {
      this.lastActivityAt = now;
      return;
    }

    const timeSinceLastActivity = now - this.lastActivityAt;

    if (timeSinceLastActivity < this.idleThresholdMs) {
      // User is active
      this.activeDuration += timeSinceLastActivity;
    } else {
      // User went idle across boundary
      this.idleDuration += timeSinceLastActivity;
    }

    this.lastActivityAt = now;
    this.notifyUI();
  }

  private startNewSession(now: number) {
    this.startTime = now;
    this.lastActivityAt = now;
    this.activeDuration = 0;
    this.idleDuration = 0;
    
    Logger.info(`Session started at ${new Date(now).toLocaleTimeString()}`);
    this.notifyUI();

    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    this.heartbeatInterval = setInterval(() => {
      this.checkIdleState();
    }, this.HEARTBEAT_INTERVAL_MS);
  }

  public checkIdleState(now: number = Date.now()) {
    if (this.startTime !== null && this.lastActivityAt !== null) {
      const timeSinceLastActivity = now - this.lastActivityAt;
      if (timeSinceLastActivity >= this.idleThresholdMs) {
        Logger.info(`Idle threshold (${this.idleThresholdMs / 60000}m) reached. Finalizing active session.`);
        this.finalizeSession(this.lastActivityAt);
      }
    }
  }

  public stop() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  public finalizeSession(now: number = Date.now()): CodeStreakSession | null {
    if (this.startTime === null || this.lastActivityAt === null) {
      this.notifyUI();
      return null;
    }

    const timeSinceLastActivity = now - this.lastActivityAt;

    if (timeSinceLastActivity < this.idleThresholdMs) {
      this.activeDuration += timeSinceLastActivity;
    } else {
      this.idleDuration += timeSinceLastActivity;
    }

    const localId = Date.now().toString(36) + Math.random().toString(36).substring(2);

    const session: CodeStreakSession = {
      localId,
      startTime: new Date(this.startTime).toISOString(),
      endTime: new Date(now).toISOString(),
      durationSeconds: Math.max(0, Math.floor((now - this.startTime) / 1000)),
      activeDurationMs: this.activeDuration,
      idleDurationMs: this.idleDuration,
      activeDuration: this.activeDuration,
      idleDuration: this.idleDuration,
      projectName: this.projectName || undefined,
      workspaceName: this.workspaceName || undefined,
      language: this.primaryLanguage || (Array.from(this.languages)[0] || 'Unknown'),
      languages: Array.from(this.languages),
      createdAt: new Date().toISOString()
    };

    // Save session to local storage queue
    const pending = this.storage.get<CodeStreakSession[]>('codestreak_pending_sessions') || [];
    pending.push(session);
    this.storage.update('codestreak_pending_sessions', pending);

    Logger.info(`Session finalized: ${session.localId}, active ${Math.floor(session.activeDurationMs / 60000)}m, project: ${session.projectName || 'Default'}`);

    this.startTime = null;
    this.lastActivityAt = null;
    this.activeDuration = 0;
    this.idleDuration = 0;
    this.workspaceName = null;
    this.projectName = null;
    this.primaryLanguage = null;
    this.languages.clear();
    this.stop();
    this.notifyUI();

    return session;
  }

  public getPendingSessions(): CodeStreakSession[] {
    return this.storage.get<CodeStreakSession[]>('codestreak_pending_sessions') || [];
  }

  public clearPendingSessions() {
    this.storage.update('codestreak_pending_sessions', []);
  }

  public isSessionActive(): boolean {
    return this.startTime !== null;
  }

  public getActiveMinutes(): number {
    return Math.floor(this.activeDuration / (60 * 1000));
  }

  public getIdleMinutes(): number {
    return Math.floor(this.idleDuration / (60 * 1000));
  }

  private notifyUI() {
    const activeMins = this.getActiveMinutes();
    const pendingCount = this.getPendingSessions().length;
    this.updateUI(activeMins, this.isSessionActive(), pendingCount);
  }
}

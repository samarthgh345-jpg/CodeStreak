import * as vscode from 'vscode';
import { StorageService } from './SessionManager';
import * as http from 'http';
import * as https from 'https';
import { AuthService } from './AuthService';
import { Logger } from './logger';

export class SyncService {
  private readonly SYNC_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes
  private storage: StorageService;
  private backendUrl: string;
  private authService: AuthService;
  private intervalId: NodeJS.Timeout | null = null;
  private onPreferencesFetched?: (prefs: any) => void;
  private autoSyncEnabled: boolean = true;

  constructor(storage: StorageService, backendUrl: string, authService: AuthService, onPreferencesFetched?: (prefs: any) => void) {
    this.storage = storage;
    this.backendUrl = backendUrl;
    this.authService = authService;
    this.onPreferencesFetched = onPreferencesFetched;
  }

  public setAutoSyncEnabled(enabled: boolean) {
    this.autoSyncEnabled = enabled;
  }

  public start() {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => this.sync(), this.SYNC_INTERVAL_MS);
    // Try an initial sync
    setTimeout(() => this.sync(), 5000);
  }

  public stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private isSyncing: boolean = false;

  public async sync(isManual: boolean = false) {
    Logger.info(`CodeStreak: sync() called. isSyncing=${this.isSyncing}, isManual=${isManual}`);
    if (this.isSyncing) return;
    Logger.info('CodeStreak: sync() starting.');
    this.isSyncing = true;
    try {
      await this.doSync(isManual);
    } finally {
      this.isSyncing = false;
      Logger.info('CodeStreak: sync() completed. isSyncing reset to false.');
    }
  }

  private async doSync(isManual: boolean) {
    Logger.info('CodeStreak: doSync() starting, requesting token...');
    const token = await this.authService.getToken();
    Logger.info(`CodeStreak: doSync() token retrieval complete. Token present: ${!!token}`);

    if (!token) {
        // No token, skip sync
        Logger.info('CodeStreak: Sync paused (Authentication required).');
        return;
    }

    if (this.onPreferencesFetched) {
      try {
        const prefs = await this.authService.fetchPreferences();
        if (prefs) {
          this.onPreferencesFetched(prefs);
        }
      } catch (e: any) {
        Logger.info(`CodeStreak: Failed to fetch preferences during sync: ${e.message}`);
      }
    }

    if (!this.autoSyncEnabled && !isManual) {
      Logger.info('CodeStreak: autoSync is disabled and this is not a manual sync. Skipping queue processing.');
      return;
    }

    const pending = this.storage.get<any[]>('codestreak_pending_sessions') || [];
    Logger.info(`CodeStreak: pending queue count after reading globalState: ${pending.length}`);
    if (pending.length === 0) return;

    let successCount = 0;
    const newPending = [...pending];

    for (let i = 0; i < pending.length; i++) {
      const session = pending[i];
      if (!session.sessionId && session.localId) {
        session.sessionId = session.localId;
      }
      let attempts = 0;
      const maxAttempts = 4; // Initial + 3 retries
      let success = false;
      let is401 = false;

      while (attempts < maxAttempts && !success && !is401) {
        if (attempts > 0) {
           const delayMs = Math.pow(2, attempts - 1) * 1000;
           await new Promise(r => setTimeout(r, delayMs));
        }
        attempts++;
        try {
          Logger.info(`CodeStreak: About to post session ${session.sessionId}, attempt ${attempts}`);
          await this.postSession(session, token);
          success = true;
        } catch (error: any) {
          const status = error.statusCode;
          if (status === 401) {
             Logger.info('CodeStreak: Sync failed (Unauthorized). Token may be expired.');
             is401 = true;
          } else if (status === 400) {
             Logger.info(`CodeStreak: Sync failed (Validation error) for session ${session.sessionId}.`);
             break; // Stop retries for this invalid session
          } else if (status === 409 || status === 200) {
             // Idempotent duplicate handled as success
             success = true;
          } else {
             Logger.info(`CodeStreak: Sync attempt ${attempts} failed for session ${session.sessionId}: ${error.message}`);
          }
        }
      }

      if (success) {
         newPending.shift();
         successCount++;
         this.storage.update('codestreak_pending_sessions', newPending);
         Logger.info(`CodeStreak: Session ${session.sessionId} successfully removed from the queue.`);
      } else {
         if (is401) {
             vscode.window.showWarningMessage('CodeStreak: Authentication expired. Please login again.');
         }
         // Break out of the queue to maintain FIFO
         break;
      }
    }

    if (successCount > 0) {
      Logger.info(`CodeStreak: Synced ${successCount} sessions successfully.`);
    }
  }

  private postSession(session: any, token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const url = new URL(`${this.backendUrl}/api/sessions`);
      Logger.info(`CodeStreak: Request URL: ${url.toString()}`);
      const reqModule = url.protocol === 'https:' ? https : http;

      const payload = JSON.stringify(session);

      const options = {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'Content-Length': Buffer.byteLength(payload)
        }
      };

      const req = reqModule.request(options, (res) => {
        Logger.info(`CodeStreak: HTTP Response status: ${res.statusCode}`);
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve();
        } else {
          const err: any = new Error(`Status code: ${res.statusCode}`);
          err.statusCode = res.statusCode;
          reject(err);
        }
      });

      req.on('error', (e) => reject(e));
      req.write(payload);
      req.end();
    });
  }
}

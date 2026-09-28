import * as vscode from 'vscode';
import { SessionManager } from './SessionManager';
import { ActivityTracker } from './activityTracker';
import { SyncService } from './SyncService';
import { Logger } from './logger';
import { AuthService } from './AuthService';

let sessionManager: SessionManager;
let activityTracker: ActivityTracker;
let syncService: SyncService;
let authService: AuthService;
let statusBarItem: vscode.StatusBarItem;

let isTrackingEnabled: boolean = true;
let isAutoSyncEnabled: boolean = true;

export function activate(context: vscode.ExtensionContext) {
  Logger.info('CodeStreak extension activating...');

  const config = vscode.workspace.getConfiguration('codestreak');
  const idleThreshold = config.get<number>('idleThresholdMinutes', 5);
  const backendUrl = config.get<string>('backendUrl', 'http://localhost:3001');

  isTrackingEnabled = config.get<boolean>('enableTracking', true);
  isAutoSyncEnabled = config.get<boolean>('autoSync', true);

  // Setup Status Bar
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'codestreak.showStatus';
  statusBarItem.text = '🔥 CodeStreak: Idle';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Setup Auth Service
  authService = new AuthService(context.secrets, backendUrl);

  // Setup Session Manager
  sessionManager = new SessionManager(
    context.globalState,
    (activeMinutes: number, isActive?: boolean, pendingCount: number = 0) => {
      updateStatusBar(activeMinutes, isActive, pendingCount);
    },
    idleThreshold
  );

  // Setup Activity Tracker
  activityTracker = new ActivityTracker(event => {
    if (!isTrackingEnabled) {
      Logger.info('Activity ignored because tracking is disabled (isTrackingEnabled = false)');
      return;
    }

    sessionManager.handleActivity(
      event.type,
      event.languageId,
      event.fileName,
      event.timestamp,
      event.workspaceName
    );
  });
  context.subscriptions.push(activityTracker);

  // Setup Sync Service
  syncService = new SyncService(context.globalState, backendUrl, authService, (prefs) => {
    Logger.info(`CodeStreak: Applying preferences from server: ${JSON.stringify(prefs)}`);
    if (prefs) {
      if (prefs.idleTimeoutMinutes !== undefined) {
        sessionManager.setIdleThresholdMinutes(prefs.idleTimeoutMinutes);
      }
      
      const newTracking = prefs.enableTracking !== undefined ? prefs.enableTracking : vscode.workspace.getConfiguration('codestreak').get<boolean>('enableTracking', true);
      if (isTrackingEnabled && !newTracking) {
        Logger.info('CodeStreak: Tracking disabled remotely, finalizing active session.');
        sessionManager.finalizeSession();
      }
      isTrackingEnabled = newTracking;

      const newAutoSync = prefs.autoSync !== undefined ? prefs.autoSync : vscode.workspace.getConfiguration('codestreak').get<boolean>('autoSync', true);
      isAutoSyncEnabled = newAutoSync;
      syncService.setAutoSyncEnabled(newAutoSync);
    }
  });
  syncService.start();

  // Register Commands
  const showStatusCmd = vscode.commands.registerCommand('codestreak.showStatus', () => {
    const activeStr = sessionManager.isSessionActive()
      ? `Active session: ${sessionManager.getActiveMinutes()} minutes.`
      : 'No active session (Idle).';
    const pending = sessionManager.getPendingSessions().length;
    vscode.window.showInformationMessage(`CodeStreak Status — ${activeStr} (${pending} pending upload)`);
  });

  const stopSessionCmd = vscode.commands.registerCommand('codestreak.stopSession', () => {
    if (!sessionManager.isSessionActive()) {
      vscode.window.showInformationMessage('CodeStreak: No active session to stop.');
      return;
    }
    const session = sessionManager.finalizeSession();
    if (session) {
      vscode.window.showInformationMessage(`CodeStreak: Session stopped. Total active time: ${Math.floor(session.activeDurationMs / 60000)}m.`);
    }
  });

  const syncSessionsCmd = vscode.commands.registerCommand('codestreak.syncSessions', async () => {
    vscode.window.showInformationMessage('CodeStreak: Attempting to sync sessions...');
    await syncService.sync(true);
    const pendingCount = sessionManager.getPendingSessions().length;
    vscode.window.showInformationMessage(`CodeStreak: Sync complete. ${pendingCount} pending session(s) remain.`);
  });

  const openDashboardCmd = vscode.commands.registerCommand('codestreak.openDashboard', () => {
    vscode.env.openExternal(vscode.Uri.parse('http://localhost:5173'));
  });

  const loginCmd = vscode.commands.registerCommand('codestreak.login', async () => {
    const email = await vscode.window.showInputBox({
      prompt: 'CodeStreak: Enter your email address',
      ignoreFocusOut: true,
    });
    if (!email) return;

    const password = await vscode.window.showInputBox({
      prompt: 'CodeStreak: Enter your password',
      password: true,
      ignoreFocusOut: true,
    });
    if (!password) return;

    const result = await authService.login(email, password);
    if (result.success) {
      vscode.window.showInformationMessage('CodeStreak: Logged in successfully.');
    } else {
      vscode.window.showErrorMessage(`CodeStreak Login Failed: ${result.message}`);
    }
  });

  const logoutCmd = vscode.commands.registerCommand('codestreak.logout', async () => {
    await authService.logout();
    vscode.window.showInformationMessage('CodeStreak: Logged out successfully.');
  });

  const authStatusCmd = vscode.commands.registerCommand('codestreak.authStatus', async () => {
    const isAuth = await authService.isAuthenticated();
    if (isAuth) {
      vscode.window.showInformationMessage('CodeStreak: Logged in.');
    } else {
      vscode.window.showInformationMessage('CodeStreak: Not logged in.');
    }
  });

  context.subscriptions.push(showStatusCmd, stopSessionCmd, syncSessionsCmd, openDashboardCmd, loginCmd, logoutCmd, authStatusCmd);

  // Listen to configuration changes
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('codestreak.idleThresholdMinutes')) {
        const newThreshold = vscode.workspace.getConfiguration('codestreak').get<number>('idleThresholdMinutes', 5);
        sessionManager.setIdleThresholdMinutes(newThreshold);
        Logger.info(`Idle threshold configuration updated to ${newThreshold}m`);
      }
    })
  );

  Logger.info('CodeStreak extension activated successfully!');
}

function updateStatusBar(activeMinutes: number, isActive?: boolean, pendingCount: number = 0) {
  if (!statusBarItem) return;

  const pendingSuffix = pendingCount > 0 ? ` · ${pendingCount} pending` : '';
  if (isActive) {
    statusBarItem.text = `🔥 CodeStreak: ${activeMinutes}m${pendingSuffix}`;
  } else {
    statusBarItem.text = `🔥 CodeStreak: Idle${pendingSuffix}`;
  }
}

export function deactivate() {
  Logger.info('CodeStreak extension deactivating...');
  if (sessionManager) {
    sessionManager.finalizeSession();
    sessionManager.stop();
  }
  if (activityTracker) {
    activityTracker.dispose();
  }
  if (syncService) {
    syncService.stop();
  }
}

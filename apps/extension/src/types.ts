export interface CodeStreakSession {
  localId: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  activeDurationMs: number;
  idleDurationMs: number;
  activeDuration: number;
  idleDuration: number;
  projectName?: string;
  workspaceName?: string;
  language?: string;
  languages?: string[];
  createdAt: string;
}

export interface ActivityEvent {
  type: 'edit' | 'save' | 'focus';
  languageId: string;
  fileName: string;
  workspaceName?: string;
  projectName?: string;
  timestamp: number;
}

export interface SessionUIState {
  isActive: boolean;
  activeMinutes: number;
  pendingCount: number;
}

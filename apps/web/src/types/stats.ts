export interface ProjectStat {
  projectName: string;
  durationSeconds: number;
}

export interface LanguageStat {
  language: string;
  durationSeconds: number;
}

export interface DailyActivityStat {
  date: string; // YYYY-MM-DD
  durationSeconds: number;
}

export interface SessionStats {
  totalSessions: number;
  totalDurationSeconds: number;
  timeByProject: ProjectStat[];
  timeByLanguage: LanguageStat[];
  dailyActivity: DailyActivityStat[];
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  codingDays: number;
  lastCodingDate: string | null;
}

export interface AnalyticsSummary {
  totalActivities: number;
  codingTimeSeconds: number;
  totalSessions: number;
  codingDays: number;
  githubCommits: number;
  averageSessionSeconds: number;
  sessionCount?: number;
  activeDays?: number;
  activeDayPercentage?: number;
  averageCodingSecondsPerCodingDay?: number;
  currentStreak?: number;
  longestStreak?: number;
}

export interface DailyActivityAgg {
  date: string;
  totalActivities: number;
  githubCommits: number;
  codingTimeSeconds: number;
}

export interface ActivityBySourceAgg {
  source: string;
  count: number;
}

export interface ActivityByLanguageAgg {
  language: string;
  codingTimeSeconds: number;
  activityCount: number;
}

export interface ActivityByProjectAgg {
  project: string;
  codingTimeSeconds: number;
  activityCount: number;
}

export interface AnalyticsHighlights {
  mostActiveDay: { date: string; codingTimeSeconds: number; activityCount: number } | null;
  topLanguage: { language: string; codingTimeSeconds: number; activityCount: number } | null;
  topProject: { project: string; codingTimeSeconds: number; activityCount: number } | null;
}

export interface UnifiedAnalyticsResponse {
  success: boolean;
  data: {
    summary: AnalyticsSummary;
    dailyActivity: DailyActivityAgg[];
    activityBySource: ActivityBySourceAgg[];
    activityByLanguage: ActivityByLanguageAgg[];
    activityByProject: ActivityByProjectAgg[];
    highlights: AnalyticsHighlights;
    dailyCodingTime?: { date: string; codingSeconds: number }[];
    dailySourceActivity?: { date: string; vscodeSessions: number; githubActivities: number; leetcodeActivities: number }[];
    languages?: { language: string; codingSeconds: number; sessionCount: number }[];
    projects?: { projectName: string; vscodeCodingSeconds: number; vscodeSessionCount: number; githubActivityCount: number }[];
    sourceSummary?: {
      vscode: { codingSeconds: number; sessionCount: number };
      github: { activityCount: number };
      leetcode: { activityCount: number };
    };
    insights?: string[];
  };
}

export interface InsightsPeriod {
  startDate: string;
  endDate: string;
}

export interface InsightsSummary {
  totalCodingSeconds: number;
  totalSessions: number;
  codingDays: number;
  averageSessionSeconds: number;
}

export interface DailyActivityInsight {
  date: string;
  codingSeconds: number;
  sessions: number;
}

export interface LanguageInsight {
  language: string;
  codingSeconds: number;
  sessions: number;
}

export interface ProjectInsight {
  project: string;
  codingSeconds: number;
  sessions: number;
}

export interface HighlightInsight {
  date?: string;
  language?: string;
  project?: string;
  codingSeconds: number;
}

export interface SessionInsights {
  period: InsightsPeriod;
  summary: InsightsSummary;
  dailyActivity: DailyActivityInsight[];
  byLanguage: LanguageInsight[];
  byProject: ProjectInsight[];
  mostActiveDay: HighlightInsight | null;
  mostActiveLanguage: HighlightInsight | null;
  mostActiveProject: HighlightInsight | null;
}

export interface InsightsResponse {
  success: boolean;
  data: SessionInsights;
}

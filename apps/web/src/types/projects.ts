export type ProjectSource = 'VS_CODE' | 'GITHUB' | 'ALL';

export interface ProjectMetrics {
  projectKey: string;
  projectName: string;
  sources: ProjectSource[];
  codingTimeSeconds: number;
  sessionCount: number;
  activityCount: number;
  githubCommitCount: number;
  codingDays: number;
  lastActivityDate: string;
  languages: string[];
  githubUrl?: string;
}

export interface ProjectsResponse {
  projects: ProjectMetrics[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

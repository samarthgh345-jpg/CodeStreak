export type ActivitySourceType = 'VS_CODE' | 'GITHUB' | 'LEETCODE';

export type ActivityType = 'CODING_SESSION' | 'COMMIT' | 'PROBLEM_SOLVED';

export interface CodingActivity {
  id: string; // the MongoDB _id mapped to id if you want, or just _id
  _id: string;
  source: ActivitySourceType;
  activityType: ActivityType;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  projectName?: string;
  title?: string;
  sourceActivityId: string;
  metadata?: any;
}

export interface ActivityPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ActivityResponse {
  success: boolean;
  data: {
    activities: CodingActivity[];
    pagination: ActivityPagination;
  };
  error?: {
    message: string;
  };
}

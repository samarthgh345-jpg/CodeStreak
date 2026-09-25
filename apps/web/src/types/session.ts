export interface Session {
  _id: string;
  sessionId: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  projectName?: string;
  workspaceName?: string;
  language?: string;
  languages?: string[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SessionsResponse {
  sessions: Session[];
  pagination: PaginationMeta;
}

import { ActivitySource, NormalizedActivity } from '../ActivitySource';
import { ActivitySourceType, ActivityType } from '../../../models/CodingActivity';

export class VSCodeActivitySource implements ActivitySource {
  getSourceId(): string {
    return ActivitySourceType.VS_CODE;
  }

  validate(rawPayload: any): boolean {
    if (!rawPayload || typeof rawPayload !== 'object') return false;
    
    // We expect the raw payload to conceptually match a CodeStreak session.
    // It must have a sessionId, startTime, endTime, and durationSeconds.
    if (!rawPayload.sessionId || typeof rawPayload.sessionId !== 'string') return false;
    if (!rawPayload.startTime) return false;
    if (!rawPayload.endTime) return false;
    if (typeof rawPayload.durationSeconds !== 'number') return false;
    
    return true;
  }

  normalize(rawPayload: any): NormalizedActivity {
    if (!this.validate(rawPayload)) {
      throw new Error('Invalid VS Code session payload');
    }

    return {
      source: this.getSourceId(),
      activityType: ActivityType.CODING_SESSION,
      startedAt: new Date(rawPayload.startTime),
      endedAt: new Date(rawPayload.endTime),
      durationSeconds: rawPayload.durationSeconds,
      projectName: rawPayload.projectName,
      workspaceName: rawPayload.workspaceName,
      language: rawPayload.language || (rawPayload.languages && rawPayload.languages.length > 0 ? rawPayload.languages[0] : undefined),
      sourceActivityId: rawPayload.sessionId,
      metadata: {
        languages: rawPayload.languages || []
      }
    };
  }
}

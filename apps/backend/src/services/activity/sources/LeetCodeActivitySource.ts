import { ActivitySource, NormalizedActivity } from '../ActivitySource';
import { ActivitySourceType, ActivityType } from '../../../models/CodingActivity';

export class LeetCodeActivitySource implements ActivitySource {
  getSourceId(): string {
    return ActivitySourceType.LEETCODE;
  }

  validate(rawPayload: any): boolean {
    if (!rawPayload || typeof rawPayload !== 'object') return false;
    
    // We expect a LeetCode submission object conceptually mapped.
    if (!rawPayload.id || typeof rawPayload.id !== 'string') return false;
    if (!rawPayload.timestamp || typeof rawPayload.timestamp !== 'string') return false;
    if (!rawPayload.statusDisplay || rawPayload.statusDisplay !== 'Accepted') return false;
    if (!rawPayload.title || typeof rawPayload.title !== 'string') return false;
    
    return true;
  }

  normalize(rawPayload: any): NormalizedActivity {
    if (!this.validate(rawPayload)) {
      throw new Error('Invalid LeetCode submission payload');
    }

    const submissionDate = new Date(parseInt(rawPayload.timestamp) * 1000);

    return {
      source: this.getSourceId(),
      activityType: ActivityType.PROBLEM_SOLVED,
      startedAt: submissionDate,
      endedAt: submissionDate,
      durationSeconds: 0, // Problem solving events are point-in-time, we do NOT fabricate coding duration
      title: rawPayload.title,
      language: rawPayload.lang,
      sourceActivityId: rawPayload.id, // Stable LeetCode submission ID
      metadata: {
        titleSlug: rawPayload.titleSlug,
        statusDisplay: rawPayload.statusDisplay
      }
    };
  }
}

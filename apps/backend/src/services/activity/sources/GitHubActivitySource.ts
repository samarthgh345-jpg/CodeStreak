import { ActivitySource, NormalizedActivity } from '../ActivitySource';
import { ActivitySourceType, ActivityType } from '../../../models/CodingActivity';

export class GitHubActivitySource implements ActivitySource {
  getSourceId(): string {
    return ActivitySourceType.GITHUB;
  }

  validate(rawPayload: any): boolean {
    if (!rawPayload || typeof rawPayload !== 'object') return false;
    
    // We expect a GitHub commit object conceptually mapped.
    if (!rawPayload.sha || typeof rawPayload.sha !== 'string') return false;
    if (!rawPayload.commit || !rawPayload.commit.author || !rawPayload.commit.author.date) return false;
    if (!rawPayload.repositoryName || typeof rawPayload.repositoryName !== 'string') return false;
    
    return true;
  }

  normalize(rawPayload: any): NormalizedActivity {
    if (!this.validate(rawPayload)) {
      throw new Error('Invalid GitHub commit payload');
    }

    const commitDate = new Date(rawPayload.commit.author.date);

    return {
      source: this.getSourceId(),
      activityType: ActivityType.COMMIT,
      startedAt: commitDate,
      endedAt: commitDate,
      durationSeconds: 0, // Commits are point-in-time
      projectName: rawPayload.repositoryName,
      title: rawPayload.commit.message || 'GitHub Commit',
      sourceActivityId: rawPayload.sha,
      metadata: {
        githubUrl: rawPayload.html_url,
        stats: rawPayload.stats // lines added/deleted if available (safe metadata)
      }
    };
  }
}

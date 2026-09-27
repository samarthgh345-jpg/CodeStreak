import { Types } from 'mongoose';
import { ActivitySource, NormalizedActivity } from './ActivitySource';
import { ICodingActivity } from '../../models/CodingActivity';

export class ActivityNormalizer {
  /**
   * Normalizes a raw payload from a specific source into a standardized CodingActivity payload
   * ready to be saved to the database. Ensures user isolation and privacy.
   */
  public normalize(
    source: ActivitySource,
    rawPayload: any,
    userId: string | Types.ObjectId
  ): Partial<ICodingActivity> {
    
    // 1. Validate payload
    if (!source.validate(rawPayload)) {
      throw new Error(`Invalid payload for source ${source.getSourceId()}`);
    }

    // 2. Normalize payload
    const normalized: NormalizedActivity = source.normalize(rawPayload);

    // 3. Privacy / Validation (Double Check)
    // Never allow secrets in metadata
    if (normalized.metadata) {
      this.sanitizeMetadata(normalized.metadata);
    }

    // 4. User Isolation (Enforce userId mapping at the normalizer level)
    return {
      ...normalized,
      userId: new Types.ObjectId(userId.toString()),
    };
  }

  private sanitizeMetadata(metadata: Record<string, any>) {
    const forbiddenKeys = ['password', 'secret', 'token', 'jwt', 'credential', 'auth'];
    
    for (const key of Object.keys(metadata)) {
      if (forbiddenKeys.some(fk => key.toLowerCase().includes(fk))) {
        delete metadata[key];
      } else if (typeof metadata[key] === 'object' && metadata[key] !== null) {
        this.sanitizeMetadata(metadata[key]);
      }
    }
  }
}

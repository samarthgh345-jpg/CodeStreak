import { ICodingActivity } from '../../models/CodingActivity';

export interface NormalizedActivity extends Omit<ICodingActivity, keyof import('mongoose').Document | 'userId' | 'createdAt'> {}

export interface ActivitySource {
  /**
   * Identify the source (e.g. VS_CODE, GITHUB)
   */
  getSourceId(): string;

  /**
   * Validates if the raw payload from the source is valid
   */
  validate(rawPayload: any): boolean;

  /**
   * Converts the raw source-specific payload into a normalized Activity
   */
  normalize(rawPayload: any): NormalizedActivity;
}

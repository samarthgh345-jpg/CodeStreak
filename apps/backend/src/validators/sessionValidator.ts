import { z } from 'zod';

export const createSessionSchema = z
  .object({
    sessionId: z.string({ required_error: 'sessionId is required' })
      .min(1, 'sessionId cannot be empty')
      .max(100, 'sessionId cannot exceed 100 characters'),
    startTime: z.string({ required_error: 'startTime is required' }).datetime('startTime must be a valid ISO 8601 date string'),
    endTime: z.string({ required_error: 'endTime is required' }).datetime('endTime must be a valid ISO 8601 date string'),
    durationSeconds: z
      .number({ required_error: 'durationSeconds is required' })
      .min(0, 'durationSeconds must be non-negative')
      .max(86400 * 7, 'durationSeconds must be reasonable (max 7 days)'), // Arbitrary reasonable upper bound
    projectName: z.string().max(200, 'projectName cannot exceed 200 characters').optional(),
    workspaceName: z.string().max(200, 'workspaceName cannot exceed 200 characters').optional(),
    language: z.string().max(100, 'language cannot exceed 100 characters').optional(),
    languages: z.array(z.string().max(100, 'language string cannot exceed 100 characters'))
      .max(100, 'Cannot exceed 100 languages')
      .optional(),
  })
  .refine(
    data => new Date(data.endTime).getTime() >= new Date(data.startTime).getTime(),
    {
      message: 'endTime must be greater than or equal to startTime',
      path: ['endTime'],
    }
  );

export type CreateSessionInput = z.infer<typeof createSessionSchema>;

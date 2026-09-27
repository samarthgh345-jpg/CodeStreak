import { Types } from 'mongoose';
import { ActivityNormalizer } from '../src/services/activity/ActivityNormalizer';
import { VSCodeActivitySource } from '../src/services/activity/sources/VSCodeActivitySource';
import { ActivitySourceType, ActivityType } from '../src/models/CodingActivity';

describe('Activity Source Architecture', () => {
  const normalizer = new ActivityNormalizer();
  const vsCodeSource = new VSCodeActivitySource();
  const mockUserId = new Types.ObjectId().toString();

  describe('VSCodeActivitySource & Normalization', () => {
    it('1,2,3,4,5,6,7: normalizes a valid VS Code session into a CodingActivity', () => {
      const rawSession = {
        sessionId: 'session_123',
        startTime: new Date('2026-01-01T10:00:00Z').toISOString(),
        endTime: new Date('2026-01-01T11:00:00Z').toISOString(),
        durationSeconds: 3600,
        projectName: 'CodeStreak',
        workspaceName: 'CodeStreak-Workspace',
        language: 'typescript',
        languages: ['typescript', 'json']
      };

      const result = normalizer.normalize(vsCodeSource, rawSession, mockUserId);

      // 2. Correct source value
      expect(result.source).toBe(ActivitySourceType.VS_CODE);
      
      // 3. Correct activityType
      expect(result.activityType).toBe(ActivityType.CODING_SESSION);
      
      // 4. Correct timestamps
      expect(result.startedAt).toEqual(new Date(rawSession.startTime));
      expect(result.endedAt).toEqual(new Date(rawSession.endTime));
      
      // 5. Duration preservation
      expect(result.durationSeconds).toBe(3600);
      
      // 6. Project/language preservation
      expect(result.projectName).toBe('CodeStreak');
      expect(result.workspaceName).toBe('CodeStreak-Workspace');
      expect(result.language).toBe('typescript');
      
      // 7. sourceActivityId preservation
      expect(result.sourceActivityId).toBe('session_123');
      
      // 10. User isolation
      expect(result.userId).toBeInstanceOf(Types.ObjectId);
      expect(result.userId?.toString()).toBe(mockUserId);
    });

    it('8: handles optional fields gracefully', () => {
      const minimalSession = {
        sessionId: 'session_456',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        durationSeconds: 0
      };

      const result = normalizer.normalize(vsCodeSource, minimalSession, mockUserId);
      expect(result.projectName).toBeUndefined();
      expect(result.language).toBeUndefined();
      expect(result.metadata?.languages).toEqual([]);
    });

    it('9: strips secrets during privacy validation', () => {
      // Mocking a future source or a bloated payload that includes secrets
      const dummySource = {
        getSourceId: () => 'DUMMY_SOURCE',
        validate: () => true,
        normalize: (payload: any) => ({
          source: 'DUMMY_SOURCE',
          activityType: ActivityType.COMMIT,
          startedAt: new Date(),
          endedAt: new Date(),
          sourceActivityId: 'dummy_1',
          metadata: {
            commitMessage: 'fix typo',
            githubToken: 'ghp_secret123',
            deepNested: {
              PASSWORD: 'my_password',
              authKey: '123'
            }
          }
        })
      };

      const result = normalizer.normalize(dummySource, {}, mockUserId);
      
      expect(result.metadata?.commitMessage).toBe('fix typo');
      expect(result.metadata?.githubToken).toBeUndefined();
      expect(result.metadata?.deepNested?.PASSWORD).toBeUndefined();
      expect(result.metadata?.deepNested?.authKey).toBeUndefined();
    });

    it('11: rejects invalid VS Code activity payloads', () => {
      const invalidPayloads = [
        null,
        undefined,
        {},
        { startTime: new Date() }, // missing sessionId
        { sessionId: '123', startTime: new Date() }, // missing endTime
        { sessionId: '123', startTime: new Date(), endTime: new Date() } // missing duration
      ];

      invalidPayloads.forEach(payload => {
        expect(() => {
          normalizer.normalize(vsCodeSource, payload, mockUserId);
        }).toThrow(/Invalid payload/);
      });
    });

    it('12: structurally supports future source values without rewriting the normalizer', () => {
      const LeetCodeSource = {
        getSourceId: () => ActivitySourceType.LEETCODE,
        validate: (payload: any) => !!payload.submissionId,
        normalize: (payload: any) => ({
          source: ActivitySourceType.LEETCODE,
          activityType: ActivityType.PROBLEM_SOLVED,
          startedAt: new Date(payload.submittedAt),
          endedAt: new Date(payload.submittedAt), // instant
          sourceActivityId: payload.submissionId,
          title: payload.problemName,
          language: payload.lang,
          metadata: { difficulty: payload.difficulty }
        })
      };

      const payload = {
        submissionId: 'sub_123',
        submittedAt: new Date().toISOString(),
        problemName: 'Two Sum',
        lang: 'cpp',
        difficulty: 'Easy'
      };

      const result = normalizer.normalize(LeetCodeSource, payload, mockUserId);

      expect(result.source).toBe(ActivitySourceType.LEETCODE);
      expect(result.activityType).toBe(ActivityType.PROBLEM_SOLVED);
      expect(result.title).toBe('Two Sum');
      expect(result.language).toBe('cpp');
      expect(result.sourceActivityId).toBe('sub_123');
    });
  });
});

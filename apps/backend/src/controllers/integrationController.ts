import { Request, Response } from 'express';
import { Integration, IntegrationProvider } from '../models/Integration';
import { CodingActivity } from '../models/CodingActivity';
import { GitHubClient } from '../services/githubClient';
import { GitHubActivitySource } from '../services/activity/sources/GitHubActivitySource';
import { ActivityNormalizer } from '../services/activity/ActivityNormalizer';
import { GitHubAuthError, GitHubRateLimitError } from '../utils/githubErrors';
import jwt from 'jsonwebtoken';
import { LeetCodeClient } from '../services/leetcodeClient';
import { LeetCodeActivitySource } from '../services/activity/sources/LeetCodeActivitySource';

export const connectGitHub = async (req: Request, res: Response) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const redirectUri = process.env.GITHUB_CALLBACK_URL;
  const jwtSecret = process.env.JWT_SECRET;

  if (!clientId || !redirectUri || !jwtSecret) {
    return res.status(500).json({ success: false, error: { message: 'GitHub integration is not configured.' } });
  }

  const userId = req.user?.userId;
  if (!userId) return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });

  // Generate a secure CSRF state tied to the user, valid for 10 minutes
  const state = jwt.sign({ userId, purpose: 'github_oauth' }, jwtSecret, { expiresIn: '10m' });

  const authUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=repo,read:user&state=${state}`;
  
  res.json({ success: true, url: authUrl });
};

export const githubCallback = async (req: Request, res: Response) => {
  try {
    const { code, state } = req.body;
    if (!code) {
      return res.status(400).json({ success: false, error: { message: 'Missing OAuth code' } });
    }
    if (!state) {
      return res.status(400).json({ success: false, error: { message: 'Missing OAuth state' } });
    }

    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ success: false, error: { message: 'Server configuration error' } });
    }

    try {
      const decoded = jwt.verify(state, jwtSecret) as any;
      if (decoded.userId !== userId || decoded.purpose !== 'github_oauth') {
        return res.status(400).json({ success: false, error: { message: 'Invalid OAuth state' } });
      }
    } catch (err) {
      return res.status(400).json({ success: false, error: { message: 'Invalid or expired OAuth state' } });
    }

    // 1. Exchange code for access token
    const accessToken = await GitHubClient.exchangeCodeForToken(code);

    // 2. Fetch GitHub user identity
    const githubClient = new GitHubClient(accessToken);
    const githubUser = await githubClient.getAuthenticatedUser();

    // 3. Upsert the integration securely
    await Integration.findOneAndUpdate(
      { userId, provider: IntegrationProvider.GITHUB },
      {
        providerUserId: githubUser.id.toString(),
        username: githubUser.login,
        accessToken, // This is protected in the schema (select: false)
        scopes: ['repo', 'read:user'],
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: { username: githubUser.login } });
  } catch (error: any) {
    if (error.message.includes('bad_verification_code')) {
      // Safely handle duplicate strict-mode callbacks silently
      return res.status(400).json({ success: false, error: { message: 'Duplicate or invalid authorization code' } });
    }
    res.status(500).json({ success: false, error: { message: 'GitHub integration failed.' } }); // Safe error, no token leak
  }
};

export const getGitHubStatus = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const integration = await Integration.findOne({ userId, provider: IntegrationProvider.GITHUB });

    if (!integration) {
      return res.json({ success: true, data: { connected: false } });
    }

    res.json({
      success: true,
      data: {
        connected: true,
        username: integration.username,
        connectedAt: integration.connectedAt,
        lastSyncedAt: integration.lastSyncedAt,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to retrieve GitHub status' } });
  }
};

export const disconnectGitHub = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    await Integration.findOneAndDelete({ userId, provider: IntegrationProvider.GITHUB });
    res.json({ success: true, data: { disconnected: true } });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to disconnect GitHub' } });
  }
};

export const syncGitHub = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });

    // Must select access token for internal use during sync
    const integration = await Integration.findOne({ userId, provider: IntegrationProvider.GITHUB }).select('+accessToken');

    if (!integration || !integration.accessToken) {
      return res.status(400).json({ success: false, error: { message: 'GitHub is not connected' } });
    }

    const githubClient = new GitHubClient(integration.accessToken);
    let repos: any[];
    
    try {
      repos = await githubClient.getUserRepositories(integration.username);
    } catch (err) {
      if (err instanceof GitHubAuthError) {
        return res.status(403).json({ success: false, error: { message: 'GitHub authorization expired or was revoked. Please reconnect.' } });
      } else if (err instanceof GitHubRateLimitError) {
        return res.status(429).json({ success: false, error: { message: 'GitHub rate limit reached. Please try again later.' } });
      }
      throw err;
    }

    // Bounded sync window: last 30 days
    const sinceDate = new Date();
    sinceDate.setUTCDate(sinceDate.getUTCDate() - 30); // Use UTC safely
    sinceDate.setUTCHours(0, 0, 0, 0);

    const normalizer = new ActivityNormalizer();
    const sourceAdapter = new GitHubActivitySource();

    let synced = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const repo of repos) {
      try {
        const commits = await githubClient.getRepositoryCommits(repo.owner.login, repo.name, integration.username, sinceDate);
        
        for (const commit of commits) {
          try {
            const rawPayload = {
              ...commit,
              repositoryName: repo.name,
            };
            
            const normalized = normalizer.normalize(sourceAdapter, rawPayload, userId);
            
            const result = await CodingActivity.updateOne(
              { userId, source: normalized.source, sourceActivityId: normalized.sourceActivityId },
              { $setOnInsert: normalized },
              { upsert: true }
            );

            if (result.upsertedCount > 0) {
              synced++;
            } else {
              skipped++;
            }
          } catch (e) {
            skipped++; // Silently skip malformed individual commits
          }
        }
      } catch (err: any) {
        if (err instanceof GitHubRateLimitError) {
          errors.push('Rate limit reached during sync.');
          break; // Stop syncing remaining repos if rate limited
        }
        if (err instanceof GitHubAuthError) {
          errors.push('Authorization revoked during sync.');
          break;
        }
        errors.push(`Failed to sync repository: ${repo.name}`);
      }
    }

    // Update last synced
    integration.lastSyncedAt = new Date();
    await integration.save();

    res.json({
      success: true,
      data: {
        source: 'GITHUB',
        synced,
        skipped,
        errors: errors.length > 0 ? errors : undefined,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: { message: 'GitHub sync failed' } });
  }
};

export const connectLeetCode = async (req: Request, res: Response) => {
  try {
    const { username } = req.body;
    if (!username) {
      return res.status(400).json({ success: false, error: { message: 'LeetCode username is required' } });
    }

    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });

    const isValid = await LeetCodeClient.validateUsername(username);
    if (!isValid) {
      return res.status(400).json({ success: false, error: { message: 'Invalid LeetCode username or profile not public' } });
    }

    await Integration.findOneAndUpdate(
      { userId, provider: IntegrationProvider.LEETCODE },
      {
        providerUserId: username,
        username,
        scopes: ['public'],
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: { username } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: { message: 'Failed to connect LeetCode' } });
  }
};

export const getLeetCodeStatus = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const integration = await Integration.findOne({ userId, provider: IntegrationProvider.LEETCODE });

    if (!integration) {
      return res.json({ success: true, data: { connected: false } });
    }

    res.json({
      success: true,
      data: {
        connected: true,
        username: integration.username,
        connectedAt: integration.connectedAt,
        lastSyncedAt: integration.lastSyncedAt,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to retrieve LeetCode status' } });
  }
};

export const disconnectLeetCode = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    await Integration.findOneAndDelete({ userId, provider: IntegrationProvider.LEETCODE });
    res.json({ success: true, data: { disconnected: true } });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to disconnect LeetCode' } });
  }
};

export const syncLeetCode = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, error: { message: 'Unauthorized' } });

    const integration = await Integration.findOne({ userId, provider: IntegrationProvider.LEETCODE });

    if (!integration) {
      return res.status(400).json({ success: false, error: { message: 'LeetCode is not connected' } });
    }

    let submissions;
    try {
      submissions = await LeetCodeClient.getRecentSubmissions(integration.username, 20); // bounded sync window per requirements
    } catch (err: any) {
      return res.status(500).json({ success: false, error: { message: 'Failed to fetch LeetCode submissions' } });
    }

    const normalizer = new ActivityNormalizer();
    const sourceAdapter = new LeetCodeActivitySource();

    let synced = 0;
    let skipped = 0;

    for (const submission of submissions) {
      try {
        const normalized = normalizer.normalize(sourceAdapter, submission, userId);
        
        const result = await CodingActivity.updateOne(
          { userId, source: normalized.source, sourceActivityId: normalized.sourceActivityId },
          { $setOnInsert: normalized },
          { upsert: true }
        );

        if (result.upsertedCount > 0) {
          synced++;
        } else {
          skipped++;
        }
      } catch (e) {
        skipped++; 
      }
    }

    integration.lastSyncedAt = new Date();
    await integration.save();

    res.json({
      success: true,
      data: {
        source: 'LEETCODE',
        synced,
        skipped,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: { message: 'LeetCode sync failed' } });
  }
};

import { GitHubClient } from '../src/services/githubClient';
import { GitHubAuthError, GitHubRateLimitError } from '../src/utils/githubErrors';

global.fetch = jest.fn();

describe('GitHubClient', () => {
  let client: GitHubClient;
  const mockToken = 'mock_token';
  const owner = 'testcoder';
  const repo = 'testrepo';
  const author = 'testcoder';
  const since = new Date('2026-09-01T00:00:00Z');

  beforeEach(() => {
    client = new GitHubClient(mockToken);
    jest.clearAllMocks();
  });

  describe('getUserRepositories (Authenticated Discovery & Private Inclusion)', () => {
    it('uses /user/repos with affiliation to support private and authenticated repos safely', async () => {
      (fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => [{ name: 'repo1', private: true }, { name: 'repo2', private: false }]
      });

      const repos = await client.getUserRepositories('ignored_username');
      expect(repos).toHaveLength(2);
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/user/repos?sort=updated&per_page=100&page=1&affiliation=owner,collaborator,organization_member'),
        expect.objectContaining({ headers: expect.objectContaining({ Authorization: `Bearer ${mockToken}` }) })
      );
    });

    it('handles repository pagination', async () => {
      (fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => new Array(100).fill({ name: 'repo' })
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ name: 'repo101' }]
        });

      const repos = await client.getUserRepositories('ignored');
      expect(repos).toHaveLength(101);
      expect(fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('getRepositoryCommits (Branch Coverage & Pagination)', () => {
    it('iterates through branches to fetch commits outside the default branch', async () => {
      // Mock getRepositoryBranches
      (fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ name: 'main' }, { name: 'feature-1' }]
        })
        // Mock commits for 'main'
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ sha: 'commit_main' }]
        })
        // Mock commits for 'feature-1'
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ sha: 'commit_feat' }]
        });

      const commits = await client.getRepositoryCommits(owner, repo, author, since);
      
      expect(fetch).toHaveBeenCalledTimes(3);
      expect(commits).toHaveLength(2);
      expect(commits.find(c => c.sha === 'commit_main')).toBeDefined();
      expect(commits.find(c => c.sha === 'commit_feat')).toBeDefined();
    });

    it('handles duplicate commit idempotency safely across branches', async () => {
      (fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ name: 'main' }, { name: 'feature-1' }]
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ sha: 'shared_commit' }]
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ sha: 'shared_commit' }] // Duplicate returned from feature branch
        });

      const commits = await client.getRepositoryCommits(owner, repo, author, since);
      expect(commits).toHaveLength(1); // Deduplicated correctly by Map
      expect(commits[0].sha).toBe('shared_commit');
    });

    it('filters correctly by author and date (author handling)', async () => {
      (fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ name: 'main' }]
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ sha: 'c1' }]
        });

      await client.getRepositoryCommits(owner, repo, author, since);
      
      expect(fetch).toHaveBeenNthCalledWith(2, 
        expect.stringContaining(`author=${author}`), 
        expect.any(Object)
      );
      expect(fetch).toHaveBeenNthCalledWith(2, 
        expect.stringContaining(`since=${encodeURIComponent(since.toISOString())}`), 
        expect.any(Object)
      );
    });

    it('handles commit pagination', async () => {
      (fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ name: 'main' }]
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => new Array(100).fill(null).map((_, i) => ({ sha: `c${i}` }))
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ sha: 'c101' }]
        });

      const commits = await client.getRepositoryCommits(owner, repo, author, since);
      expect(commits).toHaveLength(101);
      expect(fetch).toHaveBeenCalledTimes(3); // 1 for branches, 2 for commits
    });

    it('handles partial repository failure (empty/inaccessible branch or rate limit on one branch safely skips to next or breaks)', async () => {
      (fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ name: 'bad-branch' }, { name: 'good-branch' }]
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 409 // Conflict/Empty repo handling natively breaks without throwing
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [{ sha: 'good_commit' }]
        });

      const commits = await client.getRepositoryCommits(owner, repo, author, since);
      expect(commits).toHaveLength(1);
      expect(commits[0].sha).toBe('good_commit');
    });
  });

  describe('Error Handling', () => {
    it('throws GitHubRateLimitError correctly on 403 rate limit', async () => {
      const mockResponse = {
        ok: false,
        status: 403,
        headers: new Headers({
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '123456'
        })
      };
      
      (fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      await expect(client.getUserRepositories('testcoder')).rejects.toThrow(GitHubRateLimitError);
    });

    it('throws GitHubAuthError correctly on 401', async () => {
      const mockResponse = {
        ok: false,
        status: 401,
        headers: new Headers()
      };
      
      (fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      await expect(client.getUserRepositories('testcoder')).rejects.toThrow(GitHubAuthError);
    });
  });
});

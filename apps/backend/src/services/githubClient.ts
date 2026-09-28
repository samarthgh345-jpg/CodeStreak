import { GitHubAuthError, GitHubRateLimitError } from '../utils/githubErrors';

const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_OAUTH_URL = 'https://github.com/login/oauth/access_token';

export class GitHubClient {
  private accessToken: string;

  constructor(accessToken: string) {
    this.accessToken = accessToken;
  }

  static async exchangeCodeForToken(code: string): Promise<string> {
    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;
    const redirectUri = process.env.GITHUB_CALLBACK_URL;

    if (!clientId || !clientSecret || !redirectUri) {
      throw new Error('GitHub OAuth is not configured properly in the environment.');
    }

    try {
      const response = await fetch(GITHUB_OAUTH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        })
      });

      const data = await response.json();

      if (data.error) {
        throw new Error(data.error_description || data.error);
      }

      return data.access_token;
    } catch (err: any) {
      throw new Error(`Failed to exchange GitHub token: ${err.message}`);
    }
  }

  async getAuthenticatedUser() {
    try {
      const response = await fetch(`${GITHUB_API_BASE}/user`, {
        headers: this.getHeaders(),
      });
      if (!response.ok) this.handleApiError(response);
      return await response.json();
    } catch (err: any) {
      if (err instanceof GitHubAuthError || err instanceof GitHubRateLimitError) throw err;
      throw new Error(`GitHub network error: ${err.message}`);
    }
  }

  async getUserRepositories(username: string) {
    const allRepos: any[] = [];
    let page = 1;
    const maxPages = 10; // Safety limit
    
    try {
      while (page <= maxPages) {
        const response = await fetch(`${GITHUB_API_BASE}/user/repos?sort=updated&per_page=100&page=${page}&affiliation=owner,collaborator,organization_member`, {
          headers: this.getHeaders(),
        });
        
        if (!response.ok) this.handleApiError(response);
        
        const repos = await response.json();
        if (!Array.isArray(repos) || repos.length === 0) break;
        
        allRepos.push(...repos);
        
        // Stop if we got less than per_page (last page)
        if (repos.length < 100) break;
        page++;
      }
      return allRepos;
    } catch (err: any) {
      if (err instanceof GitHubAuthError || err instanceof GitHubRateLimitError) throw err;
      throw new Error(`GitHub network error: ${err.message}`);
    }
  }

  async getRepositoryBranches(owner: string, repo: string) {
    try {
      const response = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/branches?per_page=100`, {
        headers: this.getHeaders(),
      });
      if (!response.ok) {
        if (response.status === 409 || response.status === 404) return [];
        this.handleApiError(response);
      }
      return await response.json();
    } catch (err: any) {
      if (err instanceof GitHubAuthError || err instanceof GitHubRateLimitError) throw err;
      return [];
    }
  }

  async getRepositoryCommits(owner: string, repo: string, author: string, since: Date) {
    const allCommits = new Map<string, any>();
    
    let branches = await this.getRepositoryBranches(owner, repo);
    if (!Array.isArray(branches) || branches.length === 0) {
      branches = [{ name: undefined }]; // Fallback to default branch
    }

    // Limit to 50 branches to protect rate limits on very large repositories
    const branchesToProcess = branches.slice(0, 50);

    for (const branch of branchesToProcess) {
      let page = 1;
      const maxPages = 5; // Enforce bounded pagination per branch
      
      try {
        while (page <= maxPages) {
          const params: Record<string, string> = {
            author,
            since: since.toISOString(),
            per_page: '100',
            page: page.toString()
          };
          if (branch.name) {
            params.sha = branch.name;
          }

          const query = new URLSearchParams(params).toString();
          
          const response = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/commits?${query}`, {
            headers: this.getHeaders(),
          });
          
          if (!response.ok) {
            if (response.status === 409 || response.status === 404 || response.status === 422) {
              break; // Empty, inaccessible, or unprocessable branch
            }
            this.handleApiError(response);
          }
          
          const commits = await response.json();
          if (!Array.isArray(commits) || commits.length === 0) break;
          
          for (const c of commits) {
            allCommits.set(c.sha, c);
          }
          
          if (commits.length < 100) break;
          page++;
        }
      } catch (err: any) {
        if (err instanceof GitHubAuthError || err instanceof GitHubRateLimitError) throw err;
        // Silently skip problematic branches (e.g. branch was just deleted)
      }
    }
    
    return Array.from(allCommits.values());
  }

  private getHeaders() {
    return {
      Authorization: `Bearer ${this.accessToken}`,
      Accept: 'application/vnd.github.v3+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  private handleApiError(response: Response): never {
    const status = response.status;
    
    // Check for rate limit
    const remaining = response.headers.get('x-ratelimit-remaining');
    if (status === 403 && remaining === '0') {
      const reset = response.headers.get('x-ratelimit-reset');
      throw new GitHubRateLimitError(reset || '');
    }

    if (status === 401 || status === 403) {
      throw new GitHubAuthError(`GitHub API unauthorized or forbidden: ${status}`);
    }
    
    throw new Error(`GitHub API error: ${status}`);
  }
}

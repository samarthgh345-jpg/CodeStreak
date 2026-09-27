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
        const response = await fetch(`${GITHUB_API_BASE}/users/${username}/repos?sort=updated&per_page=100&page=${page}`, {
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

  async getRepositoryCommits(owner: string, repo: string, author: string, since: Date) {
    const allCommits: any[] = [];
    let page = 1;
    const maxPages = 10; // Enforce bounded pagination
    
    try {
      while (page <= maxPages) {
        const query = new URLSearchParams({
          author,
          since: since.toISOString(),
          per_page: '100',
          page: page.toString()
        }).toString();
        
        const response = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/commits?${query}`, {
          headers: this.getHeaders(),
        });
        
        if (!response.ok) {
          if (response.status === 409 || response.status === 404) {
            break; // Empty or inaccessible repo
          }
          this.handleApiError(response);
        }
        
        const commits = await response.json();
        if (!Array.isArray(commits) || commits.length === 0) break;
        
        allCommits.push(...commits);
        
        if (commits.length < 100) break;
        page++;
      }
      return allCommits;
    } catch (err: any) {
      if (err instanceof GitHubAuthError || err instanceof GitHubRateLimitError) throw err;
      throw new Error(`GitHub network error: ${err.message}`);
    }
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

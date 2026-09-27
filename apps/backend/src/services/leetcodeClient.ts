export class LeetCodeClient {
  private static readonly ENDPOINT = 'https://leetcode.com/graphql';

  static async getRecentSubmissions(username: string, limit: number = 20) {
    const query = `
      query recentAcSubmissions($username: String!, $limit: Int!) {
        recentAcSubmissionList(username: $username, limit: $limit) {
          id
          title
          titleSlug
          timestamp
          lang
          statusDisplay
        }
      }
    `;

    const response = await fetch(LeetCodeClient.ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        variables: { username, limit }
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch from LeetCode: ${response.status} ${response.statusText}`);
    }

    const data = await response.json() as any;
    if (data.errors) {
      throw new Error(`LeetCode GraphQL error: ${data.errors[0]?.message}`);
    }

    return data.data?.recentAcSubmissionList || [];
  }

  static async validateUsername(username: string): Promise<boolean> {
    const query = `
      query userPublicProfile($username: String!) {
        matchedUser(username: $username) {
          username
        }
      }
    `;

    const response = await fetch(LeetCodeClient.ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        variables: { username }
      }),
    });

    if (!response.ok) {
      return false; // Safely fail
    }

    const data = await response.json() as any;
    return !!data.data?.matchedUser;
  }
}

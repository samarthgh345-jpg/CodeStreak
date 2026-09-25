import * as vscode from 'vscode';
import * as http from 'http';
import * as https from 'https';
import { Logger } from './logger';

export class AuthService {
  private static readonly TOKEN_KEY = 'codestreak.auth.token';
  private secrets: vscode.SecretStorage;
  private backendUrl: string;

  constructor(secrets: vscode.SecretStorage, backendUrl: string) {
    this.secrets = secrets;
    this.backendUrl = backendUrl;
  }

  /**
   * Returns the securely stored JWT token, or undefined if not logged in.
   */
  public async getToken(): Promise<string | undefined> {
    return this.secrets.get(AuthService.TOKEN_KEY);
  }

  /**
   * Returns true if a token exists in SecretStorage.
   */
  public async isAuthenticated(): Promise<boolean> {
    const token = await this.getToken();
    return !!token;
  }

  /**
   * Logs out the user by deleting the stored token.
   */
  public async logout(): Promise<void> {
    await this.secrets.delete(AuthService.TOKEN_KEY);
    Logger.info('User logged out. JWT removed from SecretStorage.');
  }

  /**
   * Authenticates with the backend and stores the resulting JWT.
   */
  public async login(email: string, password: string):Promise<{ success: boolean; message?: string }> {
    return new Promise((resolve) => {
      const payload = JSON.stringify({ email, password });
      const url = new URL(`${this.backendUrl}/api/auth/login`);
      
      const options = {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        }
      };

      const reqModule = url.protocol === 'https:' ? https : http;

      const req = reqModule.request(options, (res) => {
        let body = '';

        res.on('data', chunk => {
          body += chunk;
        });

        res.on('end', async () => {
          try {
            const data = JSON.parse(body);
            
            if (res.statusCode === 200 && data.success && data.data && data.data.token) {
              await this.secrets.store(AuthService.TOKEN_KEY, data.data.token);
              Logger.info('User logged in successfully.');
              resolve({ success: true });
            } else {
              const msg = data.error?.message || 'Invalid email or password';
              Logger.info(`Login failed: ${msg}`);
              resolve({ success: false, message: msg });
            }
          } catch (e) {
            Logger.info('Failed to parse backend login response.');
            resolve({ success: false, message: 'Invalid response from backend' });
          }
        });
      });

      req.on('error', (e) => {
        Logger.info(`Network error during login: ${e.message}`);
        resolve({ success: false, message: 'Network error or backend unavailable' });
      });

      req.write(payload);
      req.end();
    });
  }
}

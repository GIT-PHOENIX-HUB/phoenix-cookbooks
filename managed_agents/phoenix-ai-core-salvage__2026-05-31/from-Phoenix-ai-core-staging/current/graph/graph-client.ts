/**
 * Microsoft Graph API Client
 *
 * Handles OAuth 2.0 authentication and API calls to Microsoft Graph.
 */

export interface GraphConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  userEmail?: string; // For delegated access
}

interface TokenInfo {
  accessToken: string;
  expiresAt: Date;
}

/**
 * Microsoft Graph API Client
 */
export class GraphClient {
  private config: GraphConfig;
  private tokenInfo: TokenInfo | null = null;
  private baseUrl = 'https://graph.microsoft.com/v1.0';

  constructor(config: GraphConfig) {
    this.config = config;
  }

  /**
   * Get OAuth access token
   */
  private async getAccessToken(): Promise<string> {
    // Return cached token if valid
    if (this.tokenInfo && this.tokenInfo.expiresAt > new Date(Date.now() + 5 * 60 * 1000)) {
      return this.tokenInfo.accessToken;
    }

    const tokenUrl = `https://login.microsoftonline.com/${this.config.tenantId}/oauth2/v2.0/token`;

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        scope: 'https://graph.microsoft.com/.default',
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Graph auth failed: ${response.status} - ${error}`);
    }

    const data = await response.json() as {
      access_token: string;
      expires_in: number;
    };

    this.tokenInfo = {
      accessToken: data.access_token,
      expiresAt: new Date(Date.now() + data.expires_in * 1000),
    };

    return this.tokenInfo.accessToken;
  }

  /**
   * Make authenticated API request
   */
  async request<T>(
    method: string,
    endpoint: string,
    body?: unknown
  ): Promise<T> {
    const token = await this.getAccessToken();

    const options: RequestInit = {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, options);

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Graph API error: ${response.status} - ${error}`);
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return {} as T;
    }

    return response.json() as Promise<T>;
  }

  /**
   * GET request helper
   */
  async get<T>(endpoint: string): Promise<T> {
    return this.request<T>('GET', endpoint);
  }

  /**
   * POST request helper
   */
  async post<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>('POST', endpoint, body);
  }

  /**
   * PATCH request helper
   */
  async patch<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>('PATCH', endpoint, body);
  }

  /**
   * DELETE request helper
   */
  async delete(endpoint: string): Promise<void> {
    await this.request<void>('DELETE', endpoint);
  }
}

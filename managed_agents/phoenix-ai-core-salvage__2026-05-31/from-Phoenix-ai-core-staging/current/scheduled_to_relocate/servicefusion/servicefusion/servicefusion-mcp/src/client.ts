import { getServiceFusionSecrets, createLogger, type ServiceFusionSecrets } from '@phoenix/shared';

const logger = createLogger('servicefusion-client');

// =============================================================================
// Types
// =============================================================================

export type Environment = 'production' | 'integration';

interface TokenCache {
  token: string;
  expiresAt: number;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
  scope?: string;
}

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  requiresApproval?: boolean;
  approvalToken?: string;
}

// =============================================================================
// Service Fusion Client
// =============================================================================

export class ServiceFusionClient {
  private tokenCache: TokenCache | null = null;
  private secrets: ServiceFusionSecrets | null = null;
  private _tenantId: string = '';
  private initialized = false;

  constructor(private environment: Environment = 'integration') {}

  // ---------------------------------------------------------------------------
  // URLs
  // ---------------------------------------------------------------------------

  private get authUrl(): string {
    return this.environment === 'production'
      ? 'https://auth.servicefusion.com/connect/token'
      : 'https://auth-integration.servicefusion.com/connect/token';
  }

  private get apiUrl(): string {
    return this.environment === 'production'
      ? 'https://api.servicefusion.com'
      : 'https://api-integration.servicefusion.com';
  }

  get tenantId(): string {
    return this._tenantId;
  }

  // ---------------------------------------------------------------------------
  // Initialization
  // ---------------------------------------------------------------------------

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.secrets = await getServiceFusionSecrets();
    this._tenantId = this.secrets.tenantId;
    this.initialized = true;

    logger.info({ tenantId: this._tenantId, environment: this.environment }, 'Service Fusion client initialized');
  }

  // ---------------------------------------------------------------------------
  // Authentication
  // ---------------------------------------------------------------------------

  private async getToken(): Promise<string> {
    if (!this.initialized) await this.initialize();

    const now = Date.now();

    // Return cached token if still valid (with 60s buffer)
    if (this.tokenCache && this.tokenCache.expiresAt > now + 60000) {
      return this.tokenCache.token;
    }

    logger.debug('Fetching new Service Fusion access token');

    const response = await fetch(this.authUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.secrets!.clientId,
        client_secret: this.secrets!.clientSecret,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error({ status: response.status, error: errorText }, 'Service Fusion auth failed');
      throw new Error(`Service Fusion auth failed: ${response.status} - ${errorText}`);
    }

    const data = (await response.json()) as TokenResponse;

    this.tokenCache = {
      token: data.access_token,
      expiresAt: now + data.expires_in * 1000,
    };

    logger.debug({ expiresIn: data.expires_in }, 'Service Fusion token obtained');
    return this.tokenCache.token;
  }

  // ---------------------------------------------------------------------------
  // API Request
  // ---------------------------------------------------------------------------

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    if (!this.initialized) await this.initialize();

    const token = await this.getToken();
    const { params, ...fetchOptions } = options;
    const method = (fetchOptions.method || 'GET').toUpperCase();

    // Enforce approval on writes unless explicitly overridden
    const shouldRequireApproval = options.requiresApproval ?? method !== 'GET';
    if (shouldRequireApproval) {
      const approvalToken = options.approvalToken || process.env.SF_APPROVAL_TOKEN;
      const allowWithoutApproval = process.env.ALLOW_SF_WRITES === 'true';
      if (!allowWithoutApproval && !approvalToken) {
        throw new Error('Service Fusion write blocked: approval token required (set SF_APPROVAL_TOKEN or ALLOW_SF_WRITES=true to bypass)');
      }
    }

    // Build URL with query params
    let url = `${this.apiUrl}${path}`;
    if (params) {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) {
          searchParams.set(key, String(value));
        }
      }
      const queryString = searchParams.toString();
      if (queryString) {
        url += `?${queryString}`;
      }
    }

    const startTime = Date.now();

    const response = await fetch(url, {
      ...fetchOptions,
      headers: {
        ...fetchOptions.headers,
        Authorization: `Bearer ${token}`,
        'SF-App-Key': this.secrets!.appKey,
        'Content-Type': 'application/json',
      },
    });

    const duration = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text();
      logger.error(
        { path, status: response.status, duration, error: errorText },
        'Service Fusion API request failed'
      );
      throw new Error(`Service Fusion API error: ${response.status} - ${errorText}`);
    }

    logger.debug({ path, status: response.status, duration }, 'Service Fusion API request completed');
    return response.json() as Promise<T>;
  }

  // ---------------------------------------------------------------------------
  // Convenience Methods
  // ---------------------------------------------------------------------------

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async get<T>(path: string, params?: Record<string, any>): Promise<T> {
    return this.request<T>(path, { method: 'GET', params, requiresApproval: false });
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      requiresApproval: true,
      body: JSON.stringify(body),
    });
  }

  async put<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PUT',
      requiresApproval: true,
      body: JSON.stringify(body),
    });
  }

  async delete<T>(path: string): Promise<T> {
    return this.request<T>(path, { method: 'DELETE', requiresApproval: true });
  }

  // ---------------------------------------------------------------------------
  // Health Check
  // ---------------------------------------------------------------------------

  async healthCheck(): Promise<boolean> {
    try {
      await this.getToken();
      return true;
    } catch {
      return false;
    }
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let clientInstance: ServiceFusionClient | null = null;

export function getClient(environment?: Environment): ServiceFusionClient {
  if (!clientInstance) {
    // Default to production since that's where Phoenix Electric's tenant is
    const env = environment || (process.env.SERVICEFUSION_ENVIRONMENT as Environment) || 'production';
    clientInstance = new ServiceFusionClient(env);
  }
  return clientInstance;
}

export function resetClient(): void {
  clientInstance = null;
}

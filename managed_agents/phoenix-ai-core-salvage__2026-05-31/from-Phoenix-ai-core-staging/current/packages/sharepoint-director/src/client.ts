// =============================================================================
// SharePoint Director Client - Microsoft Graph API
// =============================================================================

import { createLogger, getSharePointDirectorSecrets } from '@phoenix/shared';
import { withRetry } from './utils/retry-utils.js';
import { normalizePath, encodePathForGraph } from './utils/path-utils.js';
import type {
  GraphSite,
  GraphDrive,
  GraphDriveItem,
  GraphPaginatedResponse,
  GraphRecycleBinItem,
  GraphUploadSession,
  GraphAsyncJobStatus,
  TokenResponse,
} from './types/api-types.js';

const logger = createLogger('sharepoint-client');

// =============================================================================
// Configuration
// =============================================================================

export interface SharePointDirectorSecrets {
  clientId: string;
  clientSecret: string;
  tenantId: string;
}

export interface SharePointClientConfig {
  secrets?: SharePointDirectorSecrets;
  defaultSiteUrl?: string;
  defaultDriveName?: string;
}

// Phoenix Electric default configuration
const PHOENIX_DEFAULTS = {
  tenantId: 'e7d8daef-fd5b-4e0b-bf8f-32f090c7c4d5',
  siteUrl: 'https://netorgft8573518.sharepoint.com/sites/PhoenixOps',
  driveName: 'Shared Documents',
};

// =============================================================================
// Token Cache
// =============================================================================

interface TokenCache {
  token: string;
  expiresAt: number;
}

// =============================================================================
// SharePoint Client
// =============================================================================

export class SharePointClient {
  private tokenCache: TokenCache | null = null;
  private secrets: SharePointDirectorSecrets | null = null;
  private initialized = false;
  private siteCache = new Map<string, GraphSite>();
  private driveCache = new Map<string, GraphDrive>();

  private defaultSiteUrl: string;
  private defaultDriveName: string;

  constructor(private config: SharePointClientConfig = {}) {
    this.defaultSiteUrl = config.defaultSiteUrl || PHOENIX_DEFAULTS.siteUrl;
    this.defaultDriveName = config.defaultDriveName || PHOENIX_DEFAULTS.driveName;
  }

  // ---------------------------------------------------------------------------
  // Initialization & Authentication
  // ---------------------------------------------------------------------------

  async initialize(): Promise<void> {
    if (this.initialized) return;

    if (this.config.secrets) {
      this.secrets = this.config.secrets;
    } else {
      // Try to get secrets from Key Vault or environment
      this.secrets = await this.loadSecrets();
    }

    this.initialized = true;
    logger.info('SharePoint Director client initialized');
  }

  private async loadSecrets(): Promise<SharePointDirectorSecrets> {
    // Use the shared getSharePointDirectorSecrets function which handles
    // both environment variables and Key Vault
    return getSharePointDirectorSecrets();
  }

  private async getToken(): Promise<string> {
    if (!this.initialized) await this.initialize();

    const now = Date.now();

    // Return cached token if still valid (with 60s buffer)
    if (this.tokenCache && this.tokenCache.expiresAt > now + 60000) {
      return this.tokenCache.token;
    }

    logger.debug('Fetching new Graph API access token');

    const tokenUrl = `https://login.microsoftonline.com/${this.secrets!.tenantId}/oauth2/v2.0/token`;

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.secrets!.clientId,
        client_secret: this.secrets!.clientSecret,
        scope: 'https://graph.microsoft.com/.default',
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error({ status: response.status, error: errorText }, 'Graph API auth failed');
      throw new Error(`Graph API auth failed: ${response.status} - ${errorText}`);
    }

    const data = (await response.json()) as TokenResponse;

    // Validate token immediately upon acquisition
    if (!data.access_token || data.access_token.split('.').length !== 3) {
      logger.error(
        { hasToken: !!data.access_token, tokenLength: data.access_token?.length },
        'Received invalid token from Azure AD'
      );
      throw new Error('Azure AD returned an invalid token format');
    }

    this.tokenCache = {
      token: data.access_token,
      expiresAt: now + data.expires_in * 1000,
    };

    logger.debug({ expiresIn: data.expires_in, tokenFirstChars: data.access_token.substring(0, 20) }, 'Graph API token obtained');
    return this.tokenCache.token;
  }

  // ---------------------------------------------------------------------------
  // Generic Request Methods
  // ---------------------------------------------------------------------------

  private async request<T>(
    path: string,
    options: RequestInit = {},
    skipRetry = false
  ): Promise<T> {
    const doRequest = async (): Promise<T> => {
      const token = await this.getToken();

      // Validate token format (JWT should have 3 dot-separated parts)
      if (!token || token.split('.').length !== 3) {
        logger.error(
          { tokenLength: token?.length, dotCount: token?.split('.').length, method: options.method || 'GET' },
          'Invalid token format in request'
        );
        throw new Error(`Invalid access token format - token is empty or malformed (method: ${options.method || 'GET'})`);
      }

      const url = path.startsWith('http') ? path : `https://graph.microsoft.com/v1.0${path}`;

      logger.debug({ url, method: options.method || 'GET' }, 'Making Graph API request');

      const response = await fetch(url, {
        ...options,
        headers: {
          ...options.headers,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.error({ path, status: response.status, error: errorText }, 'Graph API request failed');
        throw new Error(`Graph API error: ${response.status} - ${errorText}`);
      }

      // Handle 204 No Content
      if (response.status === 204) {
        return {} as T;
      }

      return response.json() as Promise<T>;
    };

    if (skipRetry) {
      return doRequest();
    }

    return withRetry(doRequest, { maxAttempts: 3 });
  }

  async get<T>(path: string): Promise<T> {
    return this.request<T>(path, { method: 'GET' });
  }

  async post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  async delete(path: string): Promise<void> {
    await this.request<void>(path, { method: 'DELETE' });
  }

  async put<T>(path: string, body: ArrayBuffer | string, contentType = 'application/octet-stream'): Promise<T> {
    const token = await this.getToken();

    // Validate token before making request
    if (!token || token.split('.').length !== 3) {
      logger.error({ tokenLength: token?.length, hasDots: token?.includes('.') }, 'Invalid token format');
      throw new Error('Invalid access token format - token is empty or malformed');
    }

    const url = path.startsWith('http') ? path : `https://graph.microsoft.com/v1.0${path}`;

    logger.debug({ url, method: 'PUT', contentType, bodyLength: typeof body === 'string' ? body.length : body.byteLength }, 'Making PUT request');

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': contentType,
      },
      body,
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error({ url, status: response.status, error: errorText }, 'Graph API PUT request failed');
      throw new Error(`Graph API PUT error: ${response.status} - ${errorText}`);
    }

    return response.json() as Promise<T>;
  }

  // ---------------------------------------------------------------------------
  // Site Operations
  // ---------------------------------------------------------------------------

  async getSiteByUrl(siteUrl?: string): Promise<GraphSite> {
    const url = siteUrl || this.defaultSiteUrl;

    // Check cache
    if (this.siteCache.has(url)) {
      return this.siteCache.get(url)!;
    }

    // Parse URL to get hostname and site path
    const parsed = new URL(url);
    const hostname = parsed.hostname;
    const sitePath = parsed.pathname.replace('/sites/', '');

    const site = await this.get<GraphSite>(`/sites/${hostname}:/sites/${sitePath}`);
    this.siteCache.set(url, site);

    return site;
  }

  async getSiteById(siteId: string): Promise<GraphSite> {
    return this.get<GraphSite>(`/sites/${siteId}`);
  }

  async listSites(filter?: string): Promise<GraphSite[]> {
    const query = filter ? `?search=${encodeURIComponent(filter)}` : '?search=*';
    const response = await this.get<GraphPaginatedResponse<GraphSite>>(`/sites${query}`);
    return response.value;
  }

  // ---------------------------------------------------------------------------
  // Drive (Document Library) Operations
  // ---------------------------------------------------------------------------

  async getDriveForSite(siteUrl?: string): Promise<GraphDrive> {
    const url = siteUrl || this.defaultSiteUrl;

    // Check cache
    const cacheKey = `${url}:${this.defaultDriveName}`;
    if (this.driveCache.has(cacheKey)) {
      return this.driveCache.get(cacheKey)!;
    }

    const site = await this.getSiteByUrl(url);

    // Get the default document library
    const drive = await this.get<GraphDrive>(`/sites/${site.id}/drive`);
    this.driveCache.set(cacheKey, drive);

    return drive;
  }

  async listDrives(siteUrl?: string): Promise<GraphDrive[]> {
    const site = await this.getSiteByUrl(siteUrl);
    const response = await this.get<GraphPaginatedResponse<GraphDrive>>(`/sites/${site.id}/drives`);
    return response.value;
  }

  // ---------------------------------------------------------------------------
  // Item Resolution (Get item by path)
  // ---------------------------------------------------------------------------

  async getItemByPath(path: string, siteUrl?: string): Promise<GraphDriveItem> {
    const drive = await this.getDriveForSite(siteUrl);
    const normalizedPath = normalizePath(path);

    if (normalizedPath === '') {
      // Root folder
      return this.get<GraphDriveItem>(`/drives/${drive.id}/root`);
    }

    const encodedPath = encodePathForGraph(normalizedPath);
    return this.get<GraphDriveItem>(`/drives/${drive.id}/root:/${encodedPath}`);
  }

  async itemExists(path: string, siteUrl?: string): Promise<boolean> {
    try {
      await this.getItemByPath(path, siteUrl);
      return true;
    } catch (error) {
      if (error instanceof Error && error.message.includes('404')) {
        return false;
      }
      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // Folder Operations
  // ---------------------------------------------------------------------------

  async listChildren(path: string, siteUrl?: string): Promise<GraphDriveItem[]> {
    const drive = await this.getDriveForSite(siteUrl);
    const normalizedPath = normalizePath(path);

    let apiPath: string;
    if (normalizedPath === '') {
      apiPath = `/drives/${drive.id}/root/children`;
    } else {
      const encodedPath = encodePathForGraph(normalizedPath);
      apiPath = `/drives/${drive.id}/root:/${encodedPath}:/children`;
    }

    const items: GraphDriveItem[] = [];
    let nextLink: string | undefined = apiPath;

    while (nextLink) {
      const pageResponse: GraphPaginatedResponse<GraphDriveItem> = await this.get<GraphPaginatedResponse<GraphDriveItem>>(nextLink);
      items.push(...pageResponse.value);
      nextLink = pageResponse['@odata.nextLink'];
    }

    return items;
  }

  async createFolder(path: string, siteUrl?: string): Promise<GraphDriveItem> {
    const drive = await this.getDriveForSite(siteUrl);
    const normalizedPath = normalizePath(path);
    const parentPath = normalizedPath.includes('/')
      ? normalizedPath.substring(0, normalizedPath.lastIndexOf('/'))
      : '';
    const folderName = normalizedPath.includes('/')
      ? normalizedPath.substring(normalizedPath.lastIndexOf('/') + 1)
      : normalizedPath;

    let apiPath: string;
    if (parentPath === '') {
      apiPath = `/drives/${drive.id}/root/children`;
    } else {
      const encodedParent = encodePathForGraph(parentPath);
      apiPath = `/drives/${drive.id}/root:/${encodedParent}:/children`;
    }

    return this.post<GraphDriveItem>(apiPath, {
      name: folderName,
      folder: {},
      '@microsoft.graph.conflictBehavior': 'fail',
    });
  }

  async createFolderWithParents(path: string, siteUrl?: string): Promise<GraphDriveItem> {
    const normalizedPath = normalizePath(path);
    const segments = normalizedPath.split('/');

    let currentPath = '';
    let lastItem: GraphDriveItem | null = null;

    for (const segment of segments) {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;

      const exists = await this.itemExists(currentPath, siteUrl);
      if (!exists) {
        lastItem = await this.createFolder(currentPath, siteUrl);
      } else {
        lastItem = await this.getItemByPath(currentPath, siteUrl);
      }
    }

    return lastItem!;
  }

  async moveItem(itemId: string, newParentId: string, newName?: string, siteUrl?: string): Promise<GraphDriveItem> {
    const drive = await this.getDriveForSite(siteUrl);

    const body: Record<string, unknown> = {
      parentReference: { id: newParentId },
    };

    if (newName) {
      body.name = newName;
    }

    return this.patch<GraphDriveItem>(`/drives/${drive.id}/items/${itemId}`, body);
  }

  async copyItem(itemId: string, newParentId: string, newName?: string, siteUrl?: string): Promise<string> {
    const drive = await this.getDriveForSite(siteUrl);

    const body: Record<string, unknown> = {
      parentReference: { driveId: drive.id, id: newParentId },
    };

    if (newName) {
      body.name = newName;
    }

    const token = await this.getToken();

    // Validate token format
    if (!token || token.split('.').length !== 3) {
      logger.error({ tokenLength: token?.length }, 'Invalid token format in copyItem');
      throw new Error('Invalid access token format - token is empty or malformed');
    }

    const url = `https://graph.microsoft.com/v1.0/drives/${drive.id}/items/${itemId}/copy`;
    logger.debug({ url, itemId, newParentId }, 'Copying item');

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Copy failed: ${response.status} - ${errorText}`);
    }

    // Copy is async - returns a monitor URL
    const monitorUrl = response.headers.get('Location');
    return monitorUrl || '';
  }

  async renameItem(itemId: string, newName: string, siteUrl?: string): Promise<GraphDriveItem> {
    const drive = await this.getDriveForSite(siteUrl);
    return this.patch<GraphDriveItem>(`/drives/${drive.id}/items/${itemId}`, { name: newName });
  }

  async deleteItem(itemId: string, siteUrl?: string): Promise<void> {
    const drive = await this.getDriveForSite(siteUrl);
    await this.delete(`/drives/${drive.id}/items/${itemId}`);
  }

  // ---------------------------------------------------------------------------
  // File Operations
  // ---------------------------------------------------------------------------

  async uploadSmallFile(path: string, content: ArrayBuffer | string, siteUrl?: string): Promise<GraphDriveItem> {
    const drive = await this.getDriveForSite(siteUrl);
    const encodedPath = encodePathForGraph(normalizePath(path));

    return this.put<GraphDriveItem>(`/drives/${drive.id}/root:/${encodedPath}:/content`, content);
  }

  async createUploadSession(path: string, siteUrl?: string): Promise<GraphUploadSession> {
    const drive = await this.getDriveForSite(siteUrl);
    const encodedPath = encodePathForGraph(normalizePath(path));

    return this.post<GraphUploadSession>(`/drives/${drive.id}/root:/${encodedPath}:/createUploadSession`, {
      item: {
        '@microsoft.graph.conflictBehavior': 'replace',
      },
    });
  }

  async downloadFile(path: string, siteUrl?: string): Promise<ArrayBuffer> {
    const item = await this.getItemByPath(path, siteUrl);
    const downloadUrl = item['@microsoft.graph.downloadUrl'];

    if (!downloadUrl) {
      throw new Error('File has no download URL');
    }

    const response = await fetch(downloadUrl);
    if (!response.ok) {
      throw new Error(`Download failed: ${response.status}`);
    }

    return response.arrayBuffer();
  }

  async readFileContent(path: string, siteUrl?: string): Promise<string> {
    const buffer = await this.downloadFile(path, siteUrl);
    return new TextDecoder().decode(buffer);
  }

  // ---------------------------------------------------------------------------
  // Search
  // ---------------------------------------------------------------------------

  async search(query: string, siteUrl?: string): Promise<GraphDriveItem[]> {
    const drive = await this.getDriveForSite(siteUrl);
    const encodedQuery = encodeURIComponent(query);

    const response = await this.get<GraphPaginatedResponse<GraphDriveItem>>(
      `/drives/${drive.id}/root/search(q='${encodedQuery}')`
    );

    return response.value;
  }

  // ---------------------------------------------------------------------------
  // Recycle Bin
  // ---------------------------------------------------------------------------

  async listRecycleBin(siteUrl?: string, limit = 100): Promise<GraphRecycleBinItem[]> {
    const site = await this.getSiteByUrl(siteUrl);

    try {
      const response = await this.get<GraphPaginatedResponse<GraphRecycleBinItem>>(
        `/sites/${site.id}/recycleBin/items?$top=${limit}`
      );
      return response.value;
    } catch (error) {
      // Recycle bin API might not be available in all tenants
      logger.warn({ error }, 'Failed to list recycle bin, API may not be available');
      return [];
    }
  }

  async restoreFromRecycleBin(itemId: string, siteUrl?: string): Promise<void> {
    const site = await this.getSiteByUrl(siteUrl);
    await this.post(`/sites/${site.id}/recycleBin/items/${itemId}/restore`);
  }

  async permanentlyDeleteFromRecycleBin(itemId: string, siteUrl?: string): Promise<void> {
    const site = await this.getSiteByUrl(siteUrl);
    await this.delete(`/sites/${site.id}/recycleBin/items/${itemId}`);
  }

  // ---------------------------------------------------------------------------
  // Statistics & Info
  // ---------------------------------------------------------------------------

  async getDriveQuota(siteUrl?: string): Promise<GraphDrive['quota']> {
    const drive = await this.getDriveForSite(siteUrl);
    return drive.quota;
  }

  async getRecentChanges(days: number, siteUrl?: string): Promise<GraphDriveItem[]> {
    const drive = await this.getDriveForSite(siteUrl);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    // Use delta with filter
    const response = await this.get<GraphPaginatedResponse<GraphDriveItem>>(
      `/drives/${drive.id}/root/delta`
    );

    // Filter by modification date
    return response.value.filter(item => {
      const modifiedDate = new Date(item.lastModifiedDateTime);
      return modifiedDate >= new Date(since);
    });
  }

  // ---------------------------------------------------------------------------
  // Async Operation Monitoring
  // ---------------------------------------------------------------------------

  async waitForAsyncOperation(monitorUrl: string, maxWaitMs = 60000): Promise<GraphAsyncJobStatus> {
    const startTime = Date.now();
    const pollInterval = 1000;

    while (Date.now() - startTime < maxWaitMs) {
      const token = await this.getToken();

      // Validate token format
      if (!token || token.split('.').length !== 3) {
        throw new Error('Invalid access token format in waitForAsyncOperation');
      }

      const response = await fetch(monitorUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        throw new Error(`Failed to check async operation: ${response.status}`);
      }

      const status = (await response.json()) as GraphAsyncJobStatus;

      if (status.status === 'completed' || status.status === 'failed') {
        return status;
      }

      await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    throw new Error('Async operation timed out');
  }

  // ---------------------------------------------------------------------------
  // Health Check
  // ---------------------------------------------------------------------------

  async healthCheck(): Promise<boolean> {
    try {
      await this.getToken();
      const sites = await this.listSites();
      return sites.length > 0;
    } catch {
      return false;
    }
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let clientInstance: SharePointClient | null = null;

export function getSharePointClient(config?: SharePointClientConfig): SharePointClient {
  if (!clientInstance) {
    clientInstance = new SharePointClient(config);
  }
  return clientInstance;
}

export function resetSharePointClient(): void {
  clientInstance = null;
}

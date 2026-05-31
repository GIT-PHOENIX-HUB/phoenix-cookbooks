// =============================================================================
// SharePoint Director - Main Export
// Phoenix AI Core Agent #11
// =============================================================================

// Client
export { SharePointClient, getSharePointClient, resetSharePointClient } from './client.js';
export type { SharePointDirectorSecrets, SharePointClientConfig } from './client.js';

// Tools
export {
  createAllTools,
  getToolByName,
  getToolsByCategory,
  getProtectedTools,
  getToolManifest,
  createFolderTools,
  createFileTools,
  createProfileTools,
  createBulkTools,
  createSearchTools,
  createRecycleBinTools,
  createSiteTools,
} from './tools/index.js';

// Types
export * from './types/index.js';

// Utils
export { normalizePath, joinPath, getParentPath, getNameFromPath, formatBytes } from './utils/path-utils.js';
export { withRetry, FailureTracker, withBatchFailureTracking } from './utils/retry-utils.js';
export { validateProfile, validatePath, validateFolderName } from './utils/validation-utils.js';

// =============================================================================
// Package Info
// =============================================================================

export const PACKAGE_INFO = {
  name: '@phoenix/sharepoint-director',
  version: '1.0.0',
  description: 'SharePoint Director Agent for Phoenix AI - Full tenant management via Microsoft Graph API',
  agent_number: 11,
  tool_count: 39,
  categories: ['Folder', 'File', 'Profile', 'Bulk', 'Query', 'RecycleBin', 'Site'],
};

// =============================================================================
// Default Configuration
// =============================================================================

export const PHOENIX_DEFAULTS = {
  tenantId: 'e7d8daef-fd5b-4e0b-bf8f-32f090c7c4d5',
  siteUrl: 'https://netorgft8573518.sharepoint.com/sites/PhoenixOps',
  driveName: 'Shared Documents',
  appId: '5bd08dc5-c19b-462d-9e6f-1fbae1efc968',
  securityGroupId: 'a74b4433-e8bd-4ca1-9f0a-53a52670f07a',
};

// =============================================================================
// Quick Start
// =============================================================================

/**
 * Initialize SharePoint Director and get all tools
 *
 * @example
 * ```typescript
 * import { initSharePointDirector } from '@phoenix/sharepoint-director';
 *
 * const { client, tools } = await initSharePointDirector();
 *
 * // Use a tool
 * const listFolders = tools.find(t => t.name === 'sharepoint_list_folders');
 * const result = await listFolders.handler({ path: '/' });
 * ```
 */
export async function initSharePointDirector(config?: {
  clientId?: string;
  clientSecret?: string;
  tenantId?: string;
  siteUrl?: string;
}) {
  const { SharePointClient } = await import('./client.js');
  const { createAllTools } = await import('./tools/index.js');

  const client = new SharePointClient({
    secrets: config?.clientId && config?.clientSecret ? {
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      tenantId: config.tenantId || PHOENIX_DEFAULTS.tenantId,
    } : undefined,
    defaultSiteUrl: config?.siteUrl,
  });

  await client.initialize();

  const tools = createAllTools(client);

  return { client, tools };
}

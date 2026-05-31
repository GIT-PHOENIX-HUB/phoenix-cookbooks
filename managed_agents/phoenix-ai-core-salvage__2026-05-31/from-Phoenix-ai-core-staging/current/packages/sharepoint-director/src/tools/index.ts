// =============================================================================
// SharePoint Director Tool Registry
// =============================================================================

import type { SharePointClient } from '../client.js';
import type { Tool, ToolCategory } from '../types/tool-types.js';
import { createFolderTools } from './folder-tools.js';
import { createFileTools } from './file-tools.js';
import { createProfileTools } from './profile-tools.js';
import { createBulkTools } from './bulk-tools.js';
import { createSearchTools } from './search-tools.js';
import { createRecycleBinTools } from './recycle-bin-tools.js';
import { createSiteTools } from './site-tools.js';

// =============================================================================
// Tool Factory
// =============================================================================

/**
 * Create all SharePoint Director tools
 * Returns 39 fully implemented tools across 7 categories
 */
export function createAllTools(client: SharePointClient): Tool[] {
  return [
    ...createFolderTools(client),     // 8 tools
    ...createFileTools(client),       // 10 tools
    ...createProfileTools(client),    // 5 tools
    ...createBulkTools(client),       // 6 tools
    ...createSearchTools(client),     // 4 tools
    ...createRecycleBinTools(client), // 3 tools
    ...createSiteTools(client),       // 3 tools
  ];
}

// =============================================================================
// Tool Lookup Functions
// =============================================================================

/**
 * Get a tool by name
 */
export function getToolByName(tools: Tool[], name: string): Tool | undefined {
  return tools.find(t => t.name === name);
}

/**
 * Get all tools in a category
 */
export function getToolsByCategory(tools: Tool[], category: ToolCategory): Tool[] {
  return tools.filter(t => t.category === category);
}

/**
 * Get all tools that require approval
 */
export function getProtectedTools(tools: Tool[]): Tool[] {
  return tools.filter(t => t.requiresApproval);
}

/**
 * Get tool names grouped by category
 */
export function getToolManifest(tools: Tool[]): Record<ToolCategory, string[]> {
  const manifest: Record<string, string[]> = {};

  for (const tool of tools) {
    if (!manifest[tool.category]) {
      manifest[tool.category] = [];
    }
    manifest[tool.category].push(tool.name);
  }

  return manifest as Record<ToolCategory, string[]>;
}

// =============================================================================
// Re-exports
// =============================================================================

export { createFolderTools } from './folder-tools.js';
export { createFileTools } from './file-tools.js';
export { createProfileTools } from './profile-tools.js';
export { createBulkTools } from './bulk-tools.js';
export { createSearchTools } from './search-tools.js';
export { createRecycleBinTools } from './recycle-bin-tools.js';
export { createSiteTools } from './site-tools.js';

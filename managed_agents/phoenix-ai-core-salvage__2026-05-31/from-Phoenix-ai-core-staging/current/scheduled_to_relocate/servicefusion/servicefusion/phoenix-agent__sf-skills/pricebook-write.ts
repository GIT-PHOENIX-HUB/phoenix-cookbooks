/**
 * SKILL: pricebook.write
 *
 * Create/update pricebook entries and export to ServiceFusion.
 * Restricted to PA-03 (Finance) only. All operations require approval.
 */

import type { SkillDefinition } from '../skills.js';

export const PRICEBOOK_WRITE_SKILL: SkillDefinition = {
  id: 'pricebook.write',
  name: 'Pricebook Write Operations',
  version: '1.0.0',
  description: 'Create/update pricebook entries and export to ServiceFusion',
  compatibleAgents: ['PA-03'],
  promptInjection: `## PRICEBOOK WRITE ACCESS (APPROVAL REQUIRED)
You can create, update, and export pricebook entries.
ALL write operations require Shane's approval before execution.
Present proposed changes clearly before submitting for approval.
Available operations: create item, update price, bulk update, export to ServiceFusion.`,
  tools: [
    'pricebook_create_item',
    'pricebook_update_price',
    'pricebook_bulk_update',
    'pricebook_export_sf',
  ],
  dependencies: ['pricebook.lookup'],
  triggerKeywords: [
    'update price',
    'change price',
    'new code',
    'add item',
    'export pricebook',
    'import servicefusion',
    'adjust markup',
  ],
  priority: 60,
  alwaysRequiresApproval: true,
  maxRiskLevel: 'HIGH',
};

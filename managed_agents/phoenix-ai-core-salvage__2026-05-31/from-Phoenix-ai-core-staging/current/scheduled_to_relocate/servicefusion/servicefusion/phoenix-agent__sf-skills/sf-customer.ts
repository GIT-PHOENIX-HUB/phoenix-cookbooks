/**
 * SKILL: sf.customer_crud
 *
 * Create, read, update ServiceFusion customer records.
 * Compatible with PA-05 (Operations).
 */

import type { SkillDefinition } from '../skills.js';

export const SF_CUSTOMER_SKILL: SkillDefinition = {
  id: 'sf.customer_crud',
  name: 'ServiceFusion Customer Operations',
  version: '1.0.0',
  description: 'Create, read, update ServiceFusion customer records',
  compatibleAgents: ['PA-05'],
  promptInjection: `## SERVICEFUSION CUSTOMER OPERATIONS
You can manage customer records in ServiceFusion.
Read operations (search, get) are unrestricted.
Write operations (create, update) require approval.
API: https://api.servicefusion.com
Customer fields: name, email, phone, address, type, notes.`,
  tools: [
    'sf_get_customer',
    'sf_search_customers',
    'sf_create_customer',
    'sf_update_customer',
  ],
  triggerKeywords: [
    'customer',
    'client',
    'homeowner',
    'contact',
    'account',
  ],
  priority: 50,
  alwaysRequiresApproval: false,
};

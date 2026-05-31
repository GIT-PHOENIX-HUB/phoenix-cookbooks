/**
 * SKILL: sf.estimate_builder
 *
 * Create and manage estimates/proposals in ServiceFusion.
 * Compatible with PA-04 (Sales) and PA-05 (Operations).
 * Depends on pricebook.lookup for pricing data.
 */

import type { SkillDefinition } from '../skills.js';

export const SF_ESTIMATES_SKILL: SkillDefinition = {
  id: 'sf.estimate_builder',
  name: 'ServiceFusion Estimate Builder',
  version: '1.0.0',
  description: 'Create and manage estimates/proposals in ServiceFusion',
  compatibleAgents: ['PA-04', 'PA-05'],
  promptInjection: `## SERVICEFUSION ESTIMATE BUILDER
You can create, view, and manage estimates in ServiceFusion.
Estimates pull items from the pricebook. Use pricebook.lookup skill for pricing.
Creating estimates requires approval.`,
  tools: [
    'sf_create_estimate',
    'sf_get_estimate',
    'sf_search_estimates',
    'sf_update_estimate',
    'sf_send_estimate',
  ],
  dependencies: ['pricebook.lookup'],
  triggerKeywords: [
    'estimate',
    'proposal',
    'bid',
    'quote',
    'scope of work',
  ],
  priority: 55,
  alwaysRequiresApproval: false,
};

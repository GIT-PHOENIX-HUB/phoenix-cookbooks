/**
 * SKILL: sf.dispatch
 *
 * Dispatch technicians and manage scheduling in ServiceFusion.
 * Compatible with PA-05 (Operations). All dispatch actions require approval.
 */

import type { SkillDefinition } from '../skills.js';

export const SF_DISPATCH_SKILL: SkillDefinition = {
  id: 'sf.dispatch',
  name: 'ServiceFusion Dispatch',
  version: '1.0.0',
  description: 'Dispatch technicians and manage scheduling',
  compatibleAgents: ['PA-05'],
  promptInjection: `## SERVICEFUSION DISPATCH
You can dispatch technicians and manage field scheduling.
View technician availability, assign to jobs, update ETAs.
All dispatch actions require approval.`,
  tools: [
    'sf_dispatch_technician',
    'sf_get_schedule',
    'sf_get_availability',
    'sf_update_eta',
  ],
  dependencies: ['sf.job_management'],
  triggerKeywords: [
    'dispatch',
    'send tech',
    'schedule',
    'availability',
    'route',
    'eta',
    'field',
  ],
  priority: 55,
  alwaysRequiresApproval: true,
  maxRiskLevel: 'HIGH',
};

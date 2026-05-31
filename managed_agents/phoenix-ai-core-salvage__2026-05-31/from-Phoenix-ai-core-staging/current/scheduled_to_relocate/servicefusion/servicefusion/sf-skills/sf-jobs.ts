/**
 * SKILL: sf.job_management
 *
 * Manage jobs, work orders, and technician assignments in ServiceFusion.
 * Compatible with PA-05 (Operations).
 */

import type { SkillDefinition } from '../skills.js';

export const SF_JOBS_SKILL: SkillDefinition = {
  id: 'sf.job_management',
  name: 'ServiceFusion Job Management',
  version: '1.0.0',
  description: 'Manage jobs, work orders, and technician assignments',
  compatibleAgents: ['PA-05'],
  promptInjection: `## SERVICEFUSION JOB MANAGEMENT
You can manage jobs and work orders in ServiceFusion.
Job operations: view, create, update, assign technicians, update status.
Write operations require approval.`,
  tools: [
    'sf_get_job',
    'sf_search_jobs',
    'sf_create_job',
    'sf_update_job',
    'sf_assign_technician',
  ],
  triggerKeywords: [
    'job',
    'work order',
    'assign',
    'technician',
    'dispatch',
    'schedule job',
    'unassigned',
  ],
  priority: 50,
  alwaysRequiresApproval: false,
};

/**
 * SKILL: sf.invoice_processing
 *
 * Process invoices and payment tracking in ServiceFusion.
 * Compatible with PA-03 (Finance).
 */

import type { SkillDefinition } from '../skills.js';

export const SF_INVOICES_SKILL: SkillDefinition = {
  id: 'sf.invoice_processing',
  name: 'ServiceFusion Invoice Processing',
  version: '1.0.0',
  description: 'Process invoices and payment tracking',
  compatibleAgents: ['PA-03'],
  promptInjection: `## SERVICEFUSION INVOICE PROCESSING
You can view, create, and process invoices in ServiceFusion.
Link invoices to jobs and track payments.
Creating/sending invoices requires approval.`,
  tools: [
    'sf_get_invoice',
    'sf_search_invoices',
    'sf_create_invoice',
    'sf_send_invoice',
    'sf_record_payment',
  ],
  triggerKeywords: [
    'invoice',
    'bill',
    'payment',
    'accounts receivable',
    'collect',
    'outstanding',
  ],
  priority: 50,
  alwaysRequiresApproval: false,
};

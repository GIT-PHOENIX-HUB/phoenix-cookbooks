/**
 * PHOENIX AI SKILL DEFAULTS
 *
 * Factory function that creates an InMemorySkillRegistry pre-loaded
 * with all 16 core Phoenix AI skill definitions.
 *
 * Usage:
 *   const registry = createDefaultRegistry();
 *   const injector = new SkillInjector(registry);
 */

import { InMemorySkillRegistry } from './registry.js';

// Pricebook Skills
import { PRICEBOOK_LOOKUP_SKILL } from './pricebook-lookup.js';
import { PRICEBOOK_WRITE_SKILL } from './pricebook-write.js';

// ServiceFusion Skills
import { SF_CUSTOMER_SKILL } from './sf-customer.js';
import { SF_JOBS_SKILL } from './sf-jobs.js';
import { SF_DISPATCH_SKILL } from './sf-dispatch.js';
import { SF_ESTIMATES_SKILL } from './sf-estimates.js';
import { SF_INVOICES_SKILL } from './sf-invoices.js';

// Courier Skills (PA-02)
import { COURIER_EMAIL_SKILL } from './courier-email.js';
import { COURIER_CALENDAR_SKILL } from './courier-calendar.js';
import { COURIER_TEAMS_SKILL } from './courier-teams.js';

// Guardian Skills (PA-06)
import { GUARDIAN_MONITOR_SKILL } from './guardian-monitor.js';
import { GUARDIAN_ANOMALY_SKILL } from './guardian-anomaly.js';

// Knowledge Skills (PA-07)
import { KNOWLEDGE_NEC_SKILL } from './knowledge-nec.js';
import { KNOWLEDGE_REPORTS_SKILL } from './knowledge-reports.js';

// Finance Skills (PA-03)
import { FINANCE_QUICKBOOKS_SKILL } from './finance-quickbooks.js';

// Sales Skills (PA-04)
import { SALES_QUOTES_SKILL } from './sales-quotes.js';

/**
 * All 16 core skill definitions in registration order.
 * Exported for testing and inspection.
 */
export const ALL_SKILLS = [
  // Pricebook
  PRICEBOOK_LOOKUP_SKILL,
  PRICEBOOK_WRITE_SKILL,
  // ServiceFusion
  SF_CUSTOMER_SKILL,
  SF_JOBS_SKILL,
  SF_DISPATCH_SKILL,
  SF_ESTIMATES_SKILL,
  SF_INVOICES_SKILL,
  // Courier
  COURIER_EMAIL_SKILL,
  COURIER_CALENDAR_SKILL,
  COURIER_TEAMS_SKILL,
  // Guardian
  GUARDIAN_MONITOR_SKILL,
  GUARDIAN_ANOMALY_SKILL,
  // Knowledge
  KNOWLEDGE_NEC_SKILL,
  KNOWLEDGE_REPORTS_SKILL,
  // Finance
  FINANCE_QUICKBOOKS_SKILL,
  // Sales
  SALES_QUOTES_SKILL,
] as const;

/**
 * Create a new InMemorySkillRegistry pre-loaded with all 16 core skills.
 *
 * @returns A fully populated skill registry ready for use with SkillInjector
 */
export function createDefaultRegistry(): InMemorySkillRegistry {
  const registry = new InMemorySkillRegistry();

  for (const skill of ALL_SKILLS) {
    registry.register(skill);
  }

  return registry;
}

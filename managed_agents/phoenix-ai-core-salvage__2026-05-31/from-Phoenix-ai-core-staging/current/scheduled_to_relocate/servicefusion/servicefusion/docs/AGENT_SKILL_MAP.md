# Phoenix AI Agent-Skill Map

> Single source of truth for mapping all skills to the 7 canonical agents.

## 7 Canonical Agents

| ID | Name | Role |
|----|------|------|
| PA-01 | Command Orchestrator | Routes requests, manages agent mesh |
| PA-02 | Phoenix Courier | Email, Calendar, Teams |
| PA-03 | Finance & Pricing | QuickBooks, Pricebook, Invoicing |
| PA-04 | Sales & Marketing | Quotes, Proposals |
| PA-05 | Operations | Service Fusion (dispatch, jobs, scheduling) |
| PA-06 | Guardian | Security, Compliance, Code Review |
| PA-07 | Knowledge Keeper | Documentation, NEC codes, Reports |

## Claude Skills → Agent Mapping

| Claude Skill | Canonical Agent | Agent Name |
|---|---|---|
| code-reviewer | PA-06 | Guardian |
| compliance | PA-06 | Guardian |
| courier | PA-02 | Phoenix Courier |
| finance | PA-03 | Finance & Pricing |
| knowledge-keeper | PA-07 | Knowledge Keeper |
| pricing | PA-03 | Finance & Pricing |
| quote-generator | PA-04 | Sales & Marketing |
| scheduler | PA-05 | Operations / Service Fusion |
| security | PA-06 | Guardian |
| servicetitan | PA-05 | Operations / Service Fusion — DEPRECATED |

## SDK Skills → Agent Mapping

| SDK Skill | Canonical Agent | Agent Name |
|---|---|---|
| PRICEBOOK_LOOKUP_SKILL | PA-03 | Finance & Pricing |
| PRICEBOOK_WRITE_SKILL | PA-03 | Finance & Pricing |
| SF_CUSTOMER_SKILL | PA-05 | Operations |
| SF_JOBS_SKILL | PA-05 | Operations |
| SF_DISPATCH_SKILL | PA-05 | Operations |
| SF_ESTIMATES_SKILL | PA-05 | Operations |
| SF_INVOICES_SKILL | PA-05 | Operations |
| COURIER_EMAIL_SKILL | PA-02 | Phoenix Courier |
| COURIER_CALENDAR_SKILL | PA-02 | Phoenix Courier |
| COURIER_TEAMS_SKILL | PA-02 | Phoenix Courier |
| GUARDIAN_MONITOR_SKILL | PA-06 | Guardian |
| GUARDIAN_ANOMALY_SKILL | PA-06 | Guardian |
| KNOWLEDGE_NEC_SKILL | PA-07 | Knowledge Keeper |
| KNOWLEDGE_REPORTS_SKILL | PA-07 | Knowledge Keeper |
| FINANCE_QUICKBOOKS_SKILL | PA-03 | Finance & Pricing |
| SALES_QUOTES_SKILL | PA-04 | Sales & Marketing |

## MCP Server → Agent Mapping

| MCP Server | Agent | Tools |
|------------|-------|-------|
| servicefusion-mcp | PA-05 | 47 tools |
| pricebook-mcp-server | PA-03 | 6 tools |
| sharepoint-director | PA-07 | 39 tools |

---
*Generated: 2026-02-11*

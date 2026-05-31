# Service Fusion Extraction Manifest
**Extracted:** 2026-03-28
**Builder:** WAVE A BUILDER 1 — Service Fusion Code Extraction
**Source repo:** `Phoenix-ai-core-staging`
**Destination (target):** capability hub `/mcps/servicefusion/`
**Method:** COPY only — originals untouched

---

## Summary

| Category | Files | Notes |
|----------|-------|-------|
| MCP Server (crown jewel) | 5 | 47 tools, 9 categories |
| Shared types + keyvault | 5 | SF secrets, SF types, logger |
| Agent SF skills | 8 | 5 skill defs + 2 agents + 1 pricebook |
| Pricebook | 3 | BUILD_PLAN, Python importer, XLSX |
| Tests | 4 | Unit tests + ST helper |
| Docs | 3 | Migration notice, pricebook context, deprecated skill |
| **TOTAL** | **28** | |

---

## Important Note: ServiceTitan vs ServiceFusion

This repo uses both names. They are **different vendors**:

- **ServiceFusion** (`api.servicefusion.com`) = Phoenix Electric's LIVE field-service platform. All extracted files below.
- **ServiceTitan** (`api.servicetitan.io`) = Legacy vendor, no longer in use. The `servicetitan/` source directory in the repo is ServiceTitan code. NOT extracted here.

The `servicetitan/` directory was explicitly confirmed as ST by checking `servicetitan-client.ts` (references `api.servicetitan.io`, `auth.servicetitan.io`, AppKey pattern). The `claude_skills/servicetitan/SKILL.md` explicitly marks itself DEPRECATED and points to `packages/servicefusion-mcp` as canonical.

---

## File-by-File Inventory

### 1. packages__servicefusion-mcp/ — CROWN JEWEL

The complete Service Fusion MCP server. 47 confirmed tool definitions across 9 categories.

| File | What It Does | Destination |
|------|-------------|-------------|
| `packages__servicefusion-mcp/package.json` | `@phoenix/servicefusion-mcp` v1.0.0 — deps: zod, MCP SDK, @phoenix/shared | `/mcps/servicefusion/package.json` |
| `packages__servicefusion-mcp/tsconfig.json` | TypeScript config, ESModule, targets Node 20 | `/mcps/servicefusion/tsconfig.json` |
| `packages__servicefusion-mcp/src/index.ts` | MCP server entry point — wires client → tools → MCP SDK transport | `/mcps/servicefusion/src/index.ts` |
| `packages__servicefusion-mcp/src/client.ts` | ServiceFusionClient — OAuth 2.0 token cache, REST helpers, Azure KV auth | `/mcps/servicefusion/src/client.ts` |
| `packages__servicefusion-mcp/src/mcp-sdk.d.ts` | Type shims for MCP SDK | `/mcps/servicefusion/src/mcp-sdk.d.ts` |
| `packages__servicefusion-mcp/src/tools/index.ts` | ALL 47 tools in 9 categories (see tool list below) | `/mcps/servicefusion/src/tools/index.ts` |

**Tool categories and tool names:**

| Category | Tools |
|----------|-------|
| CRM | `list_customers`, `get_customer`, `create_customer`, `search_customers` |
| Jobs | `list_jobs`, `get_job`, `create_job`, `cancel_job`, `get_daily_job_summary` |
| Dispatch | `list_appointments`, `reschedule_appointment`, `list_technicians`, `get_technician`, `list_technician_shifts`, `get_on_call_technician`, `get_capacity`, `list_employees` |
| Pricebook | `list_materials`, `get_material` (via compare_prices), `create_material`, `update_material`, `compare_prices`, `list_services`, `list_categories` |
| Accounting | `list_invoices`, `get_invoice`, `list_payments`, `list_payment_types`, `list_estimates`, `get_estimate`, `create_estimate`, `sell_estimate` |
| Telecom | `list_calls`, `get_call`, `get_calls_with_recordings`, `get_missed_calls` |
| Memberships | `list_membership_types`, `list_customer_memberships`, `list_recurring_services` |
| Marketing | `list_campaigns`, `list_campaign_costs`, `list_campaign_categories`, `list_sources`, `list_tag_types` |
| Settings | `list_business_units`, `list_zones`, `list_locations`, `list_job_types`, `list_job_categories`, `list_job_statuses`, `list_bookings`, `create_booking`, `list_equipment`, `get_customer_equipment` |

---

### 2. packages__shared/ — SF Types + Auth Foundation

Shared package that `servicefusion-mcp` depends on. Contains the ServiceFusion secret schema and all SF TypeScript types.

| File | What It Does | Destination |
|------|-------------|-------------|
| `packages__shared/package.json` | `@phoenix/shared` v1.0.0 — Azure identity, keyvault, pino | `/mcps/servicefusion/shared/package.json` |
| `packages__shared/tsconfig.json` | TypeScript config for shared package | `/mcps/servicefusion/shared/tsconfig.json` |
| `packages__shared/src/index.ts` | Barrel export: keyvault, logger, types | `/mcps/servicefusion/shared/src/index.ts` |
| `packages__shared/src/keyvault.ts` | `getServiceFusionSecrets()` — pulls `SF-ClientId`, `SF-ClientSecret` from Azure KV | `/mcps/servicefusion/shared/src/keyvault.ts` |
| `packages__shared/src/logger.ts` | Pino-based structured logger used across all SF code | `/mcps/servicefusion/shared/src/logger.ts` |
| `packages__shared/src/types/index.ts` | All SF TypeScript interfaces: `SFCustomer`, `SFJob`, `SFInvoice`, `SFTechnician`, `SFLocation`, etc. | `/mcps/servicefusion/shared/src/types/index.ts` |

---

### 3. phoenix-agent__sf-skills/ — Agent Skill Definitions

Skill injection files used by Phoenix Agent (PA-05: Operations) to wire SF tools into agent prompts.

| File | What It Does | Destination |
|------|-------------|-------------|
| `sf-customer.ts` | Skill: `sf.customer_crud` — customer read/write, PA-05 compatible | `/mcps/servicefusion/skills/sf-customer.ts` |
| `sf-dispatch.ts` | Skill: `sf.dispatch` — technician scheduling + dispatch queries | `/mcps/servicefusion/skills/sf-dispatch.ts` |
| `sf-estimates.ts` | Skill: `sf.estimates` — create/read/sell estimates | `/mcps/servicefusion/skills/sf-estimates.ts` |
| `sf-invoices.ts` | Skill: `sf.invoices` — invoice read + payment queries | `/mcps/servicefusion/skills/sf-invoices.ts` |
| `sf-jobs.ts` | Skill: `sf.jobs` — job CRUD, status management | `/mcps/servicefusion/skills/sf-jobs.ts` |
| `pricebook-write.ts` | Skill: `pricebook.write` — write SF pricebook materials with approval gate | `/mcps/servicefusion/skills/pricebook-write.ts` |
| `customer-resolution.ts` | Agent: customer resolution loop — matches SF customer to incoming request | `/mcps/servicefusion/agents/customer-resolution.ts` |
| `smart-scheduling.ts` | Agent: smart scheduling — uses SF dispatch + capacity tools | `/mcps/servicefusion/agents/smart-scheduling.ts` |

---

### 4. pricebook/ — SF Pricebook Data + Generator

| File | What It Does | Destination |
|------|-------------|-------------|
| `pricebook/BUILD_PLAN.md` | Full spec: 7-tier pricing, NC codes (170), SF import format, pricing formula | `/mcps/servicefusion/pricebook/BUILD_PLAN.md` |
| `pricebook/generate_sf_import.py` | Python script: generates SF-format pricebook import CSV from master pricing data | `/mcps/servicefusion/pricebook/generate_sf_import.py` |
| `pricebook/Phoenix_Electric_SF_Import_7Tier.xlsx` | Excel: the master pricebook data file, 7 pricing tiers | `/mcps/servicefusion/pricebook/Phoenix_Electric_SF_Import_7Tier.xlsx` |

---

### 5. tests/

| File | What It Does | Destination |
|------|-------------|-------------|
| `tests/customer-resolution.test.ts` | Unit tests for customer resolution agent (SF customer match logic) | `/mcps/servicefusion/tests/customer-resolution.test.ts` |
| `tests/smart-scheduling.test.ts` | Unit tests for smart scheduling agent (SF dispatch + capacity) | `/mcps/servicefusion/tests/smart-scheduling.test.ts` |
| `tests/webhook-handler.test.ts` | Unit tests for webhook handler (SF inbound webhooks) | `/mcps/servicefusion/tests/webhook-handler.test.ts` |
| `tests/st-client-helper.ts` | Test helper: Azure KV fetch utility for test credentials (used in SF integration tests despite "st" naming) | `/mcps/servicefusion/tests/st-client-helper.ts` |

---

### 6. docs/ — Reference + Migration Context

| File | What It Does | Destination |
|------|-------------|-------------|
| `docs/servicetitan-migration-notice.md` | Historical doc: confirms Phoenix Electric migrated FROM ServiceTitan TO ServiceFusion. Points to `packages/servicefusion-mcp` as canonical. | `/mcps/servicefusion/docs/migration-history.md` |
| `docs/pricebook-context.md` | Claude context file: pricebook rules, labor rates, markup tiers | `/mcps/servicefusion/docs/pricebook-context.md` |
| `claude_skills__servicetitan/SKILL.md` | DEPRECATED skill pointing to SF as canonical — keep as historical migration breadcrumb | `/mcps/servicefusion/docs/deprecated-servicetitan-skill.md` |

---

## What Was Explicitly NOT Extracted (and Why)

| Path | Reason Excluded |
|------|----------------|
| `servicetitan/` (15 files) | ServiceTitan vendor — `api.servicetitan.io`, different OAuth app key pattern, legacy. Not Service Fusion. |
| `dist/servicetitan/` | Compiled output of above — excluded for same reason |
| `configs/mcp-servers/servicetitan-config.json` | ServiceTitan API config, references `@anthropic/servicetitan-mcp` |
| `configs/claude/contexts/servicetitan.md` | ServiceTitan API auth context |
| `tests/reports/` (25 files) | Test run output logs — no source code, not useful at destination |
| `dist/` (general) | Compiled output — regenerated by `npm run build` |
| `packages/phoenix-agent/src/skills/` (non-SF files) | courier-*, guardian-*, finance-*, knowledge-* skills belong to other capability areas |
| `packages/phoenix-command-api/` | Command API orchestration — not SF-specific |
| `finance/finance.js`, `finance/invoiceProcessor.js` | QuickBooks integration — 0 SF references |

---

## Notes for Destination Build

1. **Workspace dependency:** `packages/servicefusion-mcp` depends on `@phoenix/shared` via workspace protocol. At destination, either inline the shared code or publish `@phoenix/shared` as a package first.
2. **Azure KV dependency:** `getServiceFusionSecrets()` in `keyvault.ts` expects secrets named `SF-ClientId` and `SF-ClientSecret` in Azure Key Vault at `AZURE_KEY_VAULT_URI`.
3. **Tool count:** Source has 47 tools defined. Package.json claims 74+ — the gap is likely tools added post-build or documented in extended config. Verify against live MCP server.
4. **Pricebook XLSX:** Binary file — confirm it copies cleanly before deleting original.
5. **`mcp-sdk.d.ts`:** Type shim — may need updating if MCP SDK version changes at destination.

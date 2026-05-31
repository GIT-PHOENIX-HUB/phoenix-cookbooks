# EXTRACTION MANIFEST — ServiceFusion Code
**Prepared:** 2026-03-28
**Source repo:** Phoenix-ai-core-staging
**Destination:** phoenix-service-fusion hub repo (to be created or merged)
**Status:** COPIED — not deleted from source. Source files remain in place.

---

## Summary

The ServiceFusion integration is a complete, production-ready MCP server with 74+ tools,
a full skill system (5 skill files), agent logic (3 agents), and webhook handling.
This is not a partial integration — it is the core operational layer for Phoenix Electric
field service. It belongs in its own hub repo or the canonical SF plugin package.

**Total files extracted:** 21 source files + test reports
**Primary package:** `@phoenix/servicefusion-mcp` (790-line tool index, OAuth 2.0 client)
**Agent integration:** `@phoenix/agent` → orchestrator, customer-resolution, smart-scheduling
**Shared dependency:** `packages/shared/src/keyvault.ts` (ServiceFusionSecrets type + getter)

---

## Files Copied to This Archive

### 1. packages/servicefusion-mcp/ — THE CORE PACKAGE
The complete MCP server. Self-contained. Ready to move as-is.

| File | Lines | Purpose |
|------|-------|---------|
| `servicefusion-mcp/src/index.ts` | 73 | MCP server entrypoint, tool registration, stdio transport |
| `servicefusion-mcp/src/client.ts` | 241 | OAuth 2.0 client, token cache, paginated request handler |
| `servicefusion-mcp/src/tools/index.ts` | 790 | All 74+ tool definitions (CRM, Jobs, Invoices, Dispatch, Estimates, etc.) |
| `servicefusion-mcp/src/mcp-sdk.d.ts` | — | Type declarations for MCP SDK |
| `servicefusion-mcp/package.json` | — | `@phoenix/servicefusion-mcp`, workspace dep on `@phoenix/shared` |

**NOTE:** `client.ts` imports `getServiceFusionSecrets` from `@phoenix/shared`. The
keyvault.ts file is also extracted (see shared/ below). OAuth credentials live in
Azure Key Vault at `https://phoenixaaivault.vault.azure.net/`.

### 2. sf-skills/ — ServiceFusion Skill Definitions (from packages/phoenix-agent/src/skills/)
5 skill files defining the PA-05 (Operations) capability set.

| File | Agent | Tools Declared | Purpose |
|------|-------|----------------|---------|
| `sf-skills/sf-customer.ts` | PA-05 | sf_get_customer, sf_search_customers, sf_create_customer, sf_update_customer | Customer CRUD |
| `sf-skills/sf-jobs.ts` | PA-05 | sf_get_job, sf_search_jobs, sf_create_job, sf_update_job, sf_assign_technician | Job management |
| `sf-skills/sf-dispatch.ts` | PA-05 | sf_dispatch_technician, sf_get_schedule, sf_get_availability, sf_update_eta | Dispatch |
| `sf-skills/sf-estimates.ts` | PA-04, PA-05 | sf_create_estimate, sf_get_estimate, sf_search_estimates, sf_update_estimate, sf_send_estimate | Estimates |
| `sf-skills/sf-invoices.ts` | PA-03 | sf_get_invoice, sf_search_invoices, sf_create_invoice, sf_send_invoice, sf_record_payment | Invoicing |

### 3. agents/ — SF-Coupled Agent Logic (from packages/phoenix-agent/src/agents/)
These agents are tightly coupled to ServiceFusionClient. They belong with the SF package.

| File | Purpose |
|------|---------|
| `agents/orchestrator.ts` | OrchestratorAgent — calls SF client, routes inbound calls to customer/scheduling agents |
| `agents/customer-resolution.ts` | CustomerResolutionAgent — fuzzy-matches callers to SF customer records (Fuse.js) |
| `agents/smart-scheduling.ts` | SmartSchedulingAgent — scores/ranks scheduling slots using SF availability + geo distance |

### 4. webhooks/ — SF Webhook Handler (from packages/phoenix-agent/src/webhooks/)

| File | Purpose |
|------|---------|
| `webhooks/handler.ts` | Express webhook server for SF inbound events. Validates `x-servicefusion-signature`. |

### 5. shared/ — SF-Specific Types/Secrets (from packages/shared/src/)

| File | Purpose |
|------|---------|
| `shared/keyvault.ts` | `ServiceFusionSecrets` interface + `getServiceFusionSecrets()`. Also contains Graph, SharePoint, Anthropic, OpenAI secrets. Extract only the SF portion or keep full file. |

### 6. docs/ — Reference Documentation

| File | Purpose |
|------|---------|
| `docs/servicetitan.md` | Legacy migration notice + ServiceTitan historical reference. Keep for context. |
| `docs/AGENT_SKILL_MAP.md` | Canonical map of all 7 agents. SF = PA-05 (Operations). Keep for context. |

### 7. tests/ — SF Integration Tests (from tests/)

| File | Purpose |
|------|---------|
| `tests/st-client.ts` | Test helper — loads SF OAuth secrets from Key Vault for integration tests |
| `tests/mcp-integration.test.ts` | MCP integration test suite |
| `tests/reports/` | 20+ timestamped MCP test report .md files (2025-12-26 through 2026-01-03) |

---

## Files With SF References — NOT Extracted (peripheral only)

These files reference SF but are not SF-specific. They stay in the source repo.

| File | Why Not Extracted |
|------|-------------------|
| `packages/phoenix-agent/src/skills/index.ts` | Barrel export for ALL skills, not SF-only |
| `packages/phoenix-agent/src/skills/defaults.ts` | Registry factory for all 16 skills |
| `packages/phoenix-agent/src/skills/pricebook-write.ts` | Pricebook skill — mentions SF export as one feature |
| `packages/phoenix-agent/src/index.ts` | Phoenix agent entrypoint — SF is one endpoint |
| `packages/shared/src/index.ts` | Shared package barrel export |
| `packages/sharepoint-director/src/tools/profile-tools.ts` | SharePoint — SF mentioned as pattern reference only |
| `packages/sharepoint-director/src/tools/bulk-tools.ts` | SharePoint — same |
| `packages/sharepoint-director/src/types/tool-types.ts` | Comment references SF pattern |
| `packages/sharepoint-director/src/types/profile-types.ts` | No SF logic |
| `packages/sharepoint-director/src/utils/validation-utils.ts` | No SF logic |
| `vitest.config.ts` | Test config — includes `@phoenix/servicefusion-mcp` path alias only |
| `configs/agent_registry.json` | Agent registry — PA-05 maps to SF, but file covers all 10 agents |
| `configs/claude/settings.local.json` | Claude permissions — SF appears in historical bash entries |
| `tests/unit/smart-scheduling.test.ts` | Unit test for smart-scheduling agent |
| `tests/unit/seven-agent-orchestrator.test.ts` | Unit test for orchestrator |
| `tests/unit/customer-resolution.test.ts` | Unit test for customer resolution |
| `tests/unit/webhook-handler.test.ts` | Unit test for webhook handler |
| `servicetitan/index.ts` | DEPRECATED legacy ServiceTitan shim (explicitly deprecated in comments) |
| `claude_skills/servicetitan/SKILL.md` | DEPRECATED legacy SF/ST skill doc |
| `docs/vision/*.md` | Vision alignment docs — SF mentioned as PA-05 target |

---

## Notes for Receiving Repo

1. **OAuth dependency:** `client.ts` requires `AZURE_KEY_VAULT_URI` env var pointing to `https://phoenixaaivault.vault.azure.net/`. SF client ID/secret live there as Key Vault secrets.
2. **Workspace deps:** Package uses `@phoenix/shared` workspace protocol. When moving to a new repo, you must either copy `packages/shared/` or republish the shared package.
3. **74+ tools confirmed:** The `tools/index.ts` is 790 lines with full CRM, Jobs, Dispatch, Estimates, Invoices, Calls, Pricebook, Recurring Services, Zones, Business Units, and Campaigns coverage.
4. **Webhook secret:** `SERVICEFUSION_WEBHOOK_SECRET` env var required for production webhook validation.
5. **No OpenClaw/ClawRouter dependency.** This code is entirely clean of any OpenClaw-era code.

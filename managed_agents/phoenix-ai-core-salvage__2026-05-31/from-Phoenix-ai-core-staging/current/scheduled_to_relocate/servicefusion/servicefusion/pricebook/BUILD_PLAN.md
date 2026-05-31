# Phoenix Electric: Unified Pricebook + 7-Agent SDK Plan

## Decisions Locked

| Decision | Answer |
|----------|--------|
| Agent count | 7 agents (PA-01 to PA-07), extensible via **skills** not agents |
| Pricebook output | ServiceFusion only (no ServiceTitan) |
| Tier prefixes | NC_, RM_, COM_, COMRM_, **FP_** (Fixed Price), **SMP_** (Small Projects), GEN_ |
| Generac scope | Curated 15-20 items (not full 170 clone) |
| Premium formula | Phoenix Cost x 1.20 (loyalty discount tier) |
| NC status | 170 codes, complete |
| SF API access | Endpoints documented, credentials pending. Build with mocks. |

## Price Hierarchy (Per Item)

```
Phoenix Cost = (Hours x $48.58) + (Material x (1 + Markup))   [internal]
Premium      = Phoenix Cost x 1.20                             [loyalty]
Member       = Phoenix Cost x 1.30                             [membership]
List         = Phoenix Cost x 1.40                             [standard customer]
Add-On       = List x 0.90                                     [bundle discount]
Afterhours   = List x 1.50                                     [emergency]

Material Markup: <$50=7% | $50-500=12% | $500-1500=17% | $1500+=25%
Labor: $48.58/hr burdened (cost) | $115/hr billable (customer)
```

## 7 Category Tiers

| # | Prefix | Name | Items | Adjustment |
|---|--------|------|-------|------------|
| 1 | NC_ | New Construction | 170 | Base (standard calc) |
| 2 | RM_ | Remodel | 170 | +20% on labor portion |
| 3 | COM_ | Commercial | 170 | +10% labor, +15% materials (commercial-grade) |
| 4 | COMRM_ | Commercial Remodel | 170 | +12% labor over COM_ |
| 5 | FP_ | Fixed Price (Service) | 170 | NC x 1.50, rounded to nearest $5 |
| 6 | SMP_ | Small Projects | 170 | +20% over NC (middle tier default) |
| 7 | GEN_ | Generac Generators | ~20 | Curated equipment items, 100% margin |
| | | **TOTAL** | **~1,040** | |

---

## TRACK 1: PRICEBOOK BUILD (5 Phases)

### Phase P1: Data Foundation
**Goal:** Extract 170 NC base items with full cost breakdown

1. Read pricebook MCP server data (`/Users/shanewarehime/Phoenix_Local/pricebook-mcp-server/src/index.ts`) - has 170 items with phoenixPrice, memberPrice, hours
2. Back-calculate material costs: `materialWithMarkup = phoenixPrice - (hours x 48.58)`
3. Cross-validate against BOM files in `05_PRICEBOOK/03_BOM_SECTIONS/` (8 *_COMPLETED.md files)
4. Build normalized NC base dataset with all fields: code, baseCode, name, description, category, subcategory, laborHours, materialCost, materialMarkup, all 6 price points
5. Output: `nc-base.json` - single source of truth for all tier generation

**Files:**
- READ: `/Users/shanewarehime/Phoenix_Local/pricebook-mcp-server/src/index.ts`
- READ: `05_PRICEBOOK/03_BOM_SECTIONS/*.md` (all 8)
- CREATE: `/Users/shanewarehime/Phoenix_Local/pricebook-mcp-server/src/data/nc-base.json`

### Phase P2: Clone NC into 6 Tiers
**Goal:** Generate all ~1,040 items from NC base

**RM_ (Remodel, 170 items):**
```
rmLabor = ncLabor x 1.20
rmPhoenixCost = rmLabor + ncMaterialWithMarkup
Same materials as NC (residential-grade)
```

**COM_ (Commercial, 170 items):**
```
comLabor = ncLabor x 1.10
comMaterial = ncMaterial x 1.15 (commercial-grade uplift)
Recalculate material markup on new cost
comPhoenixCost = comLabor + comMaterialWithMarkup
```

**COMRM_ (Commercial Remodel, 170 items):**
```
comrmLabor = comLabor x 1.12
comrmPhoenixCost = comrmLabor + comMaterialWithMarkup
```

**FP_ (Fixed Price/Service, 170 items):**
```
fpPhoenixCost = round(ncPhoenixCost x 1.50, nearest $5)
All other tiers derived from fpPhoenixCost
```

**SMP_ (Small Projects, 170 items):**
```
smpPhoenixCost = ncPhoenixCost x 1.20
All other tiers derived from smpPhoenixCost
```

**GEN_ (Generac, ~20 curated items):**
```
Manual creation - equipment-focused:
GEN_7KW, GEN_10KW, GEN_14KW, GEN_16KW, GEN_20KW, GEN_22KW, GEN_24KW
GEN_MAINT, GEN_XFER_100, GEN_XFER_200, GEN_PAD, GEN_GAS_LINE
GEN_PERMIT, GEN_STARTUP, GEN_ANNUAL_SVC
Equipment pricing: Cost x 2.0 base margin
Reference: 6 years of ServiceFusion invoice history (when API access available)
```

### Phase P3: ServiceFusion Import File
**Goal:** Produce import-ready .xlsx

**SF Services Import Columns:**
| Column | Maps To |
|--------|---------|
| Category | Tier name ("New Construction", "Remodel", etc.) |
| Service Name | "NC_DEV_SW_1P - Single Pole Deco" |
| Rate Name | "Single Pole Deco" (display name) |
| Is Active | "Yes" |
| Service Description | Full description |
| Task Code | Pricebook code (NC_DEV_SW_1P) |
| Rate | List Price (Phoenix Cost x 1.40) |
| Internal Cost | Phoenix Cost |
| Member Rate | Phoenix Cost x 1.30 |
| Add On Rate | List x 0.90 |
| Premium Rate | Phoenix Cost x 1.20 |
| Value Rate | Phoenix Cost |
| Afterhours Rate | List x 1.50 |

**Approach:** Create Python script using openpyxl (pattern from existing `create_servicetitan_import.py`)
**Output:** `/Users/shanewarehime/Master_Build_PB/_WORKING/Phoenix_Electric_SF_Import_7Tier.xlsx`

### Phase P4: Update Pricebook MCP Server
**Goal:** Restructure from 170 hardcoded items to dynamic tier engine

1. Create `pricing-engine.ts` - tier calculation functions
2. Create `data/nc-base.json` - NC base data (from P1)
3. At startup: dynamically generate all 7 tiers from NC base
4. Expand `PricebookItem` interface: all 6 price points + tier + baseCode
5. Add new MCP tools: `pricebook_get_tier_pricing`, `pricebook_compare_tiers`, `pricebook_export_tier`
6. Update existing tools: add `tier` parameter to search/get/calculate

**Files to modify:**
- `/Users/shanewarehime/Phoenix_Local/pricebook-mcp-server/src/index.ts`
- CREATE: `/Users/shanewarehime/Phoenix_Local/pricebook-mcp-server/src/pricing-engine.ts`
- CREATE: `/Users/shanewarehime/Phoenix_Local/pricebook-mcp-server/src/data/nc-base.json`

### Phase P5: Validation
1. **Formula validation:** Spot-check 5 items per tier (one from each major category: Devices, Lighting, Circuits, Panels, Specialty)
2. **Code uniqueness:** No duplicate codes across entire ~1,040 item dataset
3. **Price progression:** NC < RM (labor-driven), NC < COM (material-driven), NC < FP_ (margin-driven)
4. **SF format validation:** All required columns populated, names unique, rates numeric
5. **MCP server validation:** Query each tier, verify counts and pricing accuracy

---

## TRACK 2: 7-AGENT SDK WITH DYNAMIC SKILL INJECTION (5 Phases)

### Architecture Overview

```
User Request → PA-01 (Orchestrator)
                 ├── Classify intent
                 ├── Select target agent
                 ├── Select skills from SkillRegistry
                 ├── Compose prompt (base + skill prompts)
                 └── Route to agent with injected skills
                       │
                       ├── PA-02 Courier [skills: email, calendar, teams]
                       ├── PA-03 Finance [skills: pricebook.lookup, pricebook.write, quickbooks]
                       ├── PA-04 Sales   [skills: quote_generation, pricebook.lookup]
                       ├── PA-05 Ops     [skills: sf.customer, sf.jobs, sf.dispatch]
                       ├── PA-06 Guard   [skills: ledger_monitor, anomaly_detection]
                       └── PA-07 Know    [skills: nec_codes, reporting]
                             │
                             ├── MCP: sf-mcp-server (SF API tools)
                             ├── MCP: pricebook-mcp-server (pricing tools)
                             └── Approval Workflow (safety gate)
```

### Phase A1: Skill System Infrastructure
**Goal:** Create the skill type system and registry

**New file: `skills.ts`** - Interfaces
```typescript
interface SkillDefinition {
  id: string;              // "pricebook.lookup"
  name: string;
  compatibleAgents: AgentId[];
  promptInjection: string; // Prompt segment injected at runtime
  tools: string[];         // MCP tool names this skill provides
  triggerKeywords: string[];
  priority: number;
  dependencies?: string[];
  conflicts?: string[];
  alwaysRequiresApproval?: boolean;
}

interface SkillRegistry {
  register(skill): void;
  get(id): SkillDefinition;
  getForAgent(agentId): SkillDefinition[];
  findByKeyword(keyword): SkillDefinition[];
}

interface InjectedSkillSet {
  agentId: AgentId;
  skills: SkillDefinition[];
  composedPrompt: string;    // Base agent prompt + skill prompts
  availableTools: string[];  // Union of all skill tools
  requiresApproval: boolean;
}
```

**New file: `skills/registry.ts`** - InMemorySkillRegistry implementation

**Files:**
- CREATE: `packages/phoenix-agents/src/skills.ts`
- CREATE: `packages/phoenix-agents/src/skills/registry.ts`
- CREATE: `packages/phoenix-agents/src/skills/index.ts`

### Phase A2: Core Skill Library
**Goal:** Create initial skill definitions

| Skill ID | Agent(s) | Tools | Purpose |
|----------|----------|-------|---------|
| pricebook.lookup | PA-03, PA-04, PA-05 | pricebook_search, pricebook_get_price, pricebook_calculate | Read-only pricing |
| pricebook.write | PA-03 only | pricebook_create, pricebook_update, pricebook_export_sf | Write pricing (approval required) |
| sf.customer_crud | PA-05 | sf_get_customer, sf_create_customer, sf_update_customer | SF customer ops |
| sf.job_management | PA-05 | sf_get_job, sf_create_job, sf_assign_tech | SF job ops |
| sf.dispatch | PA-05 | sf_dispatch_tech, sf_get_schedule | SF dispatch |
| sf.estimate_builder | PA-04, PA-05 | sf_create_estimate, sf_get_estimate | SF estimates |
| sf.invoice_processing | PA-03 | sf_get_invoice, sf_create_invoice | SF invoicing |
| courier.email | PA-02 | graph_send_email, graph_get_emails | Email ops |
| courier.calendar | PA-02 | graph_get_events, graph_create_event | Calendar ops |
| courier.teams | PA-02 | teams_post_message, teams_get_messages | Teams ops |
| guardian.ledger_monitor | PA-06 | ledger_read, ledger_search | Audit monitoring |
| guardian.anomaly_detection | PA-06 | alert_create, pattern_analyze | Security alerts |
| knowledge.nec_codes | PA-07 | nec_lookup, nec_search | NEC reference |
| knowledge.reporting | PA-07 | report_generate, report_schedule | Report generation |
| finance.quickbooks | PA-03 | qb_get_invoice, qb_create_invoice | QuickBooks ops |
| sales.quote_generation | PA-04 | quote_create, quote_send | Quote workflow |

**Files:**
- CREATE: `packages/phoenix-agents/src/skills/pricebook-lookup.ts`
- CREATE: `packages/phoenix-agents/src/skills/pricebook-write.ts`
- CREATE: `packages/phoenix-agents/src/skills/sf-*.ts` (5 files)
- CREATE: `packages/phoenix-agents/src/skills/courier-*.ts` (3 files)
- CREATE: `packages/phoenix-agents/src/skills/guardian-*.ts` (2 files)
- CREATE: `packages/phoenix-agents/src/skills/knowledge-*.ts` (2 files)
- CREATE: `packages/phoenix-agents/src/skills/finance-quickbooks.ts`
- CREATE: `packages/phoenix-agents/src/skills/sales-quotes.ts`

### Phase A3: Orchestrator Enhancement
**Goal:** Add skill selection to PA-01 routing

Modify `orchestrator.ts`:
1. Add `selectSkills()` method - keyword matching against SkillRegistry
2. Add `resolveDependencies()` - auto-inject dependency skills
3. Add `removeConflicts()` - prevent conflicting skill injection
4. Modify `route()` - compose prompt from base + skills, pass tool whitelist
5. Modify `execute()` - use InjectedSkillSet instead of static AgentConfig

**Files to modify:**
- MODIFY: `packages/phoenix-agents/src/orchestrator.ts`
- MODIFY: `packages/phoenix-agents/src/types.ts`
- MODIFY: `packages/phoenix-agents/src/index.ts`

### Phase A4: Approval + LEDGER Integration
**Goal:** Wire skills into safety systems

1. Extend `ApprovalWorkflow.requiresApproval()` to check active skill set
2. Add skill metadata to `ApprovalRequest` (which skills were active)
3. Update `LedgerEntry` to log active skills per operation
4. Guardian monitors for unusual skill injection patterns
5. Add `/skills` command to CLI

**Files to modify:**
- MODIFY: `packages/phoenix-agents/src/approval.ts`
- MODIFY: `packages/phoenix-agents/src/ledger.ts`
- MODIFY: `packages/phoenix-agents/src/guardian.ts`
- MODIFY: `packages/phoenix-agents/src/cli.ts`

### Phase A5: Pricebook MCP Server (New Package)
**Goal:** Create dedicated pricebook MCP server for the SDK ecosystem

This is a NEW package in the monorepo that replaces the standalone server at `Phoenix_Local/pricebook-mcp-server/`. It implements the `PricebookProvider` interface from `sf-estimate-builder/src/types.ts`.

```
packages/pricebook-mcp-server/
├── src/
│   ├── server.ts        - McpServer with pricebook tools
│   ├── data-store.ts    - PricebookDataStore (implements PricebookProvider)
│   ├── loader.ts        - Load from nc-base.json, generate all tiers
│   ├── calculator.ts    - Pricing engine (markup, tiers, adjustments)
│   └── index.ts
├── data/
│   └── nc-base.json     - 170 NC base items
├── package.json
└── tsconfig.json
```

**MCP Tools Registered:**
- `pricebook_search` (read) - Search by name/code/category/tier
- `pricebook_get_price` (read) - Get all price points for an item
- `pricebook_calculate_estimate` (read) - Multi-item estimate with tier selection
- `pricebook_list_categories` (read) - List categories and tiers
- `pricebook_compare_tiers` (read) - Compare item across all 7 tiers
- `pricebook_create_item` (write, approval) - Create new entry
- `pricebook_update_price` (write, approval) - Update pricing
- `pricebook_export_sf` (write, approval) - Export ServiceFusion import file

---

## DEPLOYMENT TOPOLOGY

```
PHOENIX_CORE (Azure App Service - Always Running)
├── PA-01 Command Orchestrator
├── PA-06 Guardian
├── Skill Registry
├── Approval Workflow
└── LEDGER

PHOENIX_FUNCTIONS (Azure Functions - On Demand)
├── PA-02 Courier (cold start, skills injected per call)
├── PA-03 Finance (cold start, skills injected per call)
├── PA-04 Sales (cold start, skills injected per call)
└── PA-05 Operations (cold start, skills injected per call)

PHOENIX_SERVICES (Azure App Service - Always Running)
├── sf-mcp-server (ServiceFusion API tools)
├── pricebook-mcp-server (pricing tools)
└── sf-webhook-receiver (SF event handler)

PHOENIX_SCHEDULED (Azure Timer Triggers)
└── PA-07 Knowledge Keeper (5 AM weekdays)
```

---

## EXECUTION ORDER

```
TRACK 1 (Pricebook)          TRACK 2 (Agent SDK)
═══════════════════           ═══════════════════
P1: Data Foundation    ──┐    A1: Skill Infrastructure
                         │         │
P2: Clone 6 Tiers       │    A2: Skill Library
                         │         │
P3: SF Import File       │    A3: Orchestrator Enhancement
                         │         │
P4: MCP Server Update  ──┴──→ A5: Pricebook MCP Server (shared)
                                   │
P5: Validation         ←──── A4: Approval + LEDGER Integration
                                   │
                              Integration Testing
                                   │
                              Deploy to Azure
```

**Track 1 and Track 2 can run in parallel** until they converge at the pricebook MCP server (A5/P4 are the same work). Use parallel subagents.

---

## TESTING STRATEGY

**No SF sandbox available.** All testing is defensive:

1. **Unit tests:** Mock `SFOAuthClient` for all SF API calls (constructor injection pattern already exists in sf-* packages)
2. **Skill tests:** Verify registry, dependency resolution, conflict detection, prompt composition
3. **Pricebook tests:** All calculations run in-memory against nc-base.json - no API needed
4. **Integration tests:** Recorded JSON fixtures from SF API responses
5. **Dry-run mode:** Add `dryRun` flag to orchestrator - logs what WOULD happen without executing
6. **Approval guard:** Every SF write tool in `ALWAYS_REQUIRE_APPROVAL` list - even if mocks fail, approval catches it
7. **SF reads only:** When credentials arrive, test reads first (GET with `perPage: 1`)

---

## VERIFICATION CHECKLIST

- [ ] 170 NC items in nc-base.json with all cost breakdowns
- [ ] 6 generated tiers (RM, COM, COMRM, FP, SMP) with correct adjustments
- [ ] ~20 curated GEN_ items
- [ ] ~1,040 total items in pricebook
- [ ] ServiceFusion import .xlsx with all 6 SF pricing tiers populated
- [ ] Pricebook MCP server serving all tiers dynamically
- [ ] SkillRegistry with 16+ skills registered
- [ ] Orchestrator selects and injects skills based on intent
- [ ] Approval workflow respects skill-level approval requirements
- [ ] LEDGER logs active skills per operation
- [ ] CLI shows active skills in routing output
- [ ] All sf-* packages mock-tested
- [ ] Price progression validated: NC < RM, NC < COM, NC < FP_
- [ ] No duplicate codes across entire dataset
- [ ] No ServiceTitan references in new code

---

## CRITICAL FILE PATHS

**Pricebook Source:**
- MCP server: `/Users/shanewarehime/Phoenix_Local/pricebook-mcp-server/src/index.ts`
- Active Excel: `/Users/shanewarehime/Master_Build_PB/_WORKING/Pricebook_ACTIVE.xlsx`
- BOM files: `05_PRICEBOOK/03_BOM_SECTIONS/` (8 files)
- Build Runbook: `05_PRICEBOOK/02_BUILD_SPECS/PRICEBOOK_BUILD_RUNBOOK.md`
- Pricing rules: `05_PRICEBOOK/04_PRICING_LOGIC/`
- Rexel vendor data: `05_PRICEBOOK/06_REXEL_VENDOR/`

**Agent SDK Source:**
- Phoenix agents: `typescript-sdk-main/packages/phoenix-agents/src/`
- SF packages: `typescript-sdk-main/packages/sf-*/`
- SF API reference: `04_ARCHITECTURE_DOCS/SERVICEFUSION_API_COMPLETE_REFERENCE.md`
- Agent templates: `07_AGENT_TEMPLATES/`

**All paths relative to:** `/Users/shanewarehime/.Trash/VISION FILESYSTEM AI DONOT TOUGH WITHOUT PERMISSIONZZZ0/1-31-25 MCP_SDK_7-AGENT_PI-PREMIUM_HYBRED_PHOENIX-AI-COMMAND_FULL-REBUILD/MCP_SDK_7_AGENT_BUILD_2026-01-31/`

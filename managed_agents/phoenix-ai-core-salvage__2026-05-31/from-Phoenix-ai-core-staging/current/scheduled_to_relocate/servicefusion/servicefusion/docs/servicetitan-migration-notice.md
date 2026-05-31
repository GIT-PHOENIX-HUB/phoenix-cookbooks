> **MIGRATION NOTICE:** ServiceTitan references are legacy. Phoenix Electric
> uses **Service Fusion** as its field-service platform. The canonical
> integration is `packages/servicefusion-mcp` (PA-05: Operations).
> This document is retained for historical context only.

# ServiceTitan Integration

> Migrated from old-phoenix-ai-core-staging-old/.claude-docs/servicetitan.md
> > Migration Date: 2025-12-25
> >
> > ## Configuration
> >
> > | Setting | Value |
> > |---------|-------|
> > | Tenant ID | 4324869397 |
> > | Environment | Production |
> > | Auth | OAuth 2.0 via Azure Key Vault |
> >
> > ## Service Modules
> >
> > **Location:** `/servicetitan/`
> >
> > | File | Lines | Purpose |
> > |------|-------|---------|
> > | customers.ts | 657 | Customer CRUD, search, contacts, locations |
> > | jobs.ts | 858 | Job management, appointments, history |
> > | invoices.ts | 803 | Invoice CRUD, payments, aging |
> > | dispatch.ts | 793 | Dispatch board, capacity, availability |
> > | estimates.ts | ~615 | Estimate creation, selling, items |
> > | pricebook.ts | ~740 | Services, materials, equipment pricing |
> > | inventory.ts | 276 | Warehouse, stock levels |
> > | memberships.ts | ~580 | Membership types, customer memberships |
> >
> > **Location:** `/servicetitan/api/` (Extended Modules)
> >
> > | File | Purpose |
> > |------|---------|
> > | mcp-tools.ts | 1,615 lines - Full MCP tool definitions |
> > | dispatch-module.ts | Extended dispatch operations |
> > | pricebook-module.ts | Extended pricing operations |
> > | settings-module.ts | Business unit settings |
> > | accounting-module.ts | Financial integrations |
> > | scheduled-triggers.ts | Automated job triggers |
> >
> > ## MCP Tools (70+)
> >
> > ### Customer Tools
> > - `st_list_customers`, `st_get_customer`, `st_search_customers`
> > - - `st_create_customer`, `st_update_customer`
> >   - - `st_get_customer_contacts`, `st_get_customer_locations`
> >     - - `st_get_customer_memberships`
> >      
> >       - ### Job Tools
> >       - - `st_list_jobs`, `st_get_job`, `st_create_job`, `st_update_job`
> >         - - `st_cancel_job`, `st_hold_job`
> >           - - `st_get_today_jobs`, `st_get_technician_jobs`, `st_get_job_history`
> >             - - `st_add_job_note`
> >               - - `st_create_appointment`, `st_update_appointment`, `st_assign_appointment`
> >                
> >                 - ### Estimate Tools
> >                 - - `st_list_estimates`, `st_get_estimate`, `st_create_estimate`
> >                   - - `st_sell_estimate`, `st_dismiss_estimate`, `st_add_estimate_item`
> >                     - - `st_get_open_estimates`, `st_get_conversion_rate`
> >                      
> >                       - ### Invoice Tools
> >                       - - `st_list_invoices`, `st_get_invoice`, `st_create_invoice`
> >                         - - `st_void_invoice` (throws PolicyViolation)
> >                           - - `st_get_invoice_payments`, `st_add_invoice_payment`
> >                             - - `st_get_unpaid_invoices`, `st_get_invoice_aging`
> >                              
> >                               - ### Dispatch Tools
> >                               - - `st_get_capacity`, `st_get_availability`
> >                                 - - `st_get_technician_shifts`, `st_create_non_job_appointment`
> >                                   - - `st_get_dispatch_board`, `st_get_technician_location`
> >                                    
> >                                     - ### Pricebook Tools
> >                                     - - `st_list_services`, `st_get_service`
> >                                       - - `st_list_materials`, `st_get_material`
> >                                         - - `st_list_equipment`, `st_get_equipment`
> >                                           - - `st_list_categories`, `st_search_pricebook`, `st_get_price`
> >                                            
> >                                             - ## Tool Routing
> >                                            
> >                                             - **File:** `mcp/tool-executor.ts`
> >                                            
> >                                             - Tools are routed to service modules via TOOL_ROUTES table:
> > - `st_list_customers` → `customer.listCustomers()`
> > - - `st_get_job` → `job.getJob()`
> >   - - `st_create_estimate` → `estimate.createEstimate()`
> >    
> >     - ## Key Files
> >    
> >     - | Path | Purpose |
> >     - |------|---------|
> >     - | `/mcp/tool-executor.ts` | Routes MCP tools to services |
> > | `/mcp/tool-registry.ts` | Aggregates all tool definitions |
> > | `/mcp/index.ts` | MCP server entry point |
> > | `/servicetitan/servicetitan-client.ts` | Base HTTP client with auth |

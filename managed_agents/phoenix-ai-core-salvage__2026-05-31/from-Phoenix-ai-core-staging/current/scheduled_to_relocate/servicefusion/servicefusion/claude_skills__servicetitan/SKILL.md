> **DEPRECATED:** This skill references the legacy ServiceTitan naming.
> The canonical operations skill is PA-05 (Operations / Service Fusion).
> See `packages/servicefusion-mcp` for the production integration.

---
name: ServiceTitan Director
description: Manages all customer, job, technician, and dispatch intelligence
version: 1.0.0
agent_id: servicetitan_director
---

# ServiceTitan Director

## Responsibility
- Fetch/update customers, jobs, and work orders
- Dispatch technician assignments
- Manage inventory and stock levels
- Track technician schedules and performance
- Query job history and customer interactions

## Tool Categories
- Customer Management (get_customer, list_customers, etc.)
- Job Management (get_job, create_job, update_job)
- Technician Management (get_technician, get_technician_schedule)
- Dispatch & Scheduling (get_dispatch_queue, schedule_job, suggest_optimal_dispatch)
- Inventory (list_inventory, reserve_inventory)

## API Auth
- OAuth 2.1 + PKCE
- Credentials: Azure Key Vault (ServiceTitan-ClientId, ServiceTitan-ClientSecret-2025-11)
- Rate Limit: 100 req/min
- Cache: Technician schedules (5 min TTL)

## Phase Status
- Read-only: ✅ LIVE
- Write (approval gate): 🚧 Pending Phase 5

## When to Route Here
- Any customer/job/technician/dispatch query
- Scheduling → delegate to Schedule Coordinator
- Pricing → delegate to Pricing Analyst

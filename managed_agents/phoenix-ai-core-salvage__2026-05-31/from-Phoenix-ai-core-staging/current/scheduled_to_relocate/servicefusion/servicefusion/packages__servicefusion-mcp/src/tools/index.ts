import { z } from 'zod';
import type { ServiceFusionClient } from '../client.js';
import type { PaginatedResponse, STCustomer, STJob, STTechnician, STInvoice, STCall, STPricebookMaterial } from '@phoenix/shared';

// =============================================================================
// TOOL INTERFACE
// =============================================================================

export interface Tool {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  requiresApproval: boolean;
  category: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (params: any) => Promise<unknown>;
}

// =============================================================================
// CRM TOOLS
// =============================================================================

function createCrmTools(client: ServiceFusionClient): Tool[] {
  const path = () => `/crm/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_list_customers',
      description: 'List customers with optional filters (name, active status, modified date)',
      inputSchema: z.object({
        active: z.boolean().optional(),
        name: z.string().optional(),
        modifiedOnOrAfter: z.string().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional().default(50),
      }),
      requiresApproval: false,
      category: 'CRM',
      handler: async (params) => client.get<PaginatedResponse<STCustomer>>(`${path()}/customers`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_get_customer',
      description: 'Get a specific customer by ID',
      inputSchema: z.object({ customerId: z.number() }),
      requiresApproval: false,
      category: 'CRM',
      handler: async (params: { customerId: number }) => client.get<STCustomer>(`${path()}/customers/${params.customerId}`),
    },
    {
      name: 'servicefusion_create_customer',
      description: 'Create a new customer',
      inputSchema: z.object({
        name: z.string(),
        type: z.enum(['Residential', 'Commercial']),
        address: z.object({
          street: z.string(),
          city: z.string(),
          state: z.string(),
          zip: z.string(),
        }).optional(),
        contacts: z.array(z.object({
          type: z.enum(['Phone', 'Email', 'MobilePhone']),
          value: z.string(),
        })).optional(),
      }),
      requiresApproval: true,
      category: 'CRM',
      handler: async (params) => client.post<STCustomer>(`${path()}/customers`, params),
    },
    {
      name: 'servicefusion_search_customers',
      description: 'Search customers by name, phone, or email',
      inputSchema: z.object({
        query: z.string(),
        limit: z.number().optional().default(10),
      }),
      requiresApproval: false,
      category: 'CRM',
      handler: async (params: { query: string; limit?: number }) => 
        client.get<PaginatedResponse<STCustomer>>(`${path()}/customers`, { name: params.query, pageSize: params.limit }),
    },
    {
      name: 'servicefusion_list_locations',
      description: 'List service locations',
      inputSchema: z.object({
        customerId: z.number().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'CRM',
      handler: async (params) => client.get(`${path()}/locations`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_bookings',
      description: 'List booking requests',
      inputSchema: z.object({
        status: z.enum(['Pending', 'Scheduled', 'Canceled']).optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'CRM',
      handler: async (params) => client.get(`${path()}/bookings`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_create_booking',
      description: 'Create a new booking/appointment request',
      inputSchema: z.object({
        customerId: z.number().optional(),
        name: z.string().optional(),
        phone: z.string().optional(),
        start: z.string(),
        summary: z.string().optional(),
        businessUnitId: z.number().optional(),
      }),
      requiresApproval: true,
      category: 'CRM',
      handler: async (params) => client.post(`${path()}/bookings`, params),
    },
  ];
}

// =============================================================================
// JOBS TOOLS
// =============================================================================

function createJobsTools(client: ServiceFusionClient): Tool[] {
  const path = () => `/jpm/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_list_jobs',
      description: 'List jobs with optional filters (status, customer, technician, date)',
      inputSchema: z.object({
        status: z.enum(['Pending', 'Scheduled', 'Dispatched', 'Working', 'Hold', 'Completed', 'Canceled']).optional(),
        customerId: z.number().optional(),
        technicianId: z.number().optional(),
        createdOnOrAfter: z.string().optional(),
        modifiedOnOrAfter: z.string().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional().default(50),
      }),
      requiresApproval: false,
      category: 'Jobs',
      handler: async (params) => client.get<PaginatedResponse<STJob>>(`${path()}/jobs`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_get_job',
      description: 'Get detailed information about a specific job',
      inputSchema: z.object({ jobId: z.number() }),
      requiresApproval: false,
      category: 'Jobs',
      handler: async (params: { jobId: number }) => client.get<STJob>(`${path()}/jobs/${params.jobId}`),
    },
    {
      name: 'servicefusion_create_job',
      description: 'Create a new job',
      inputSchema: z.object({
        customerId: z.number(),
        locationId: z.number(),
        jobTypeId: z.number(),
        priority: z.enum(['Low', 'Normal', 'High', 'Urgent']).optional().default('Normal'),
        summary: z.string().optional(),
      }),
      requiresApproval: true,
      category: 'Jobs',
      handler: async (params) => client.post<STJob>(`${path()}/jobs`, params),
    },
    {
      name: 'servicefusion_cancel_job',
      description: 'Cancel a job',
      inputSchema: z.object({
        jobId: z.number(),
        reason: z.string().optional(),
      }),
      requiresApproval: true,
      category: 'Jobs',
      handler: async (params: { jobId: number; reason?: string }) => 
        client.put(`${path()}/jobs/${params.jobId}/cancel`, { reason: params.reason }),
    },
    {
      name: 'servicefusion_list_appointments',
      description: 'List appointments',
      inputSchema: z.object({
        jobId: z.number().optional(),
        technicianId: z.number().optional(),
        startsOnOrAfter: z.string().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Jobs',
      handler: async (params) => client.get(`${path()}/appointments`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_reschedule_appointment',
      description: 'Reschedule an appointment',
      inputSchema: z.object({
        appointmentId: z.number(),
        start: z.string(),
        end: z.string(),
        technicianId: z.number().optional(),
      }),
      requiresApproval: true,
      category: 'Jobs',
      handler: async (params: { appointmentId: number; start: string; end: string; technicianId?: number }) => {
        const { appointmentId, ...data } = params;
        return client.put(`${path()}/appointments/${appointmentId}`, data);
      },
    },
    {
      name: 'servicefusion_list_job_types',
      description: 'List available job types',
      inputSchema: z.object({
        active: z.boolean().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Jobs',
      handler: async (params) => client.get(`${path()}/job-types`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_get_daily_job_summary',
      description: 'Get a summary of jobs for a specific date with counts by status and priority',
      inputSchema: z.object({
        date: z.string().describe('Date in YYYY-MM-DD format'),
        businessUnitId: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Jobs',
      handler: async (params: { date: string; businessUnitId?: number }) => {
        const jobs = await client.get<PaginatedResponse<STJob>>(`${path()}/jobs`, {
          createdOnOrAfter: `${params.date}T00:00:00Z`,
          createdOnOrBefore: `${params.date}T23:59:59Z`,
          businessUnitId: params.businessUnitId,
          pageSize: 100,
        });

        const byStatus: Record<string, number> = {};
        const byPriority: Record<string, number> = {};
        const urgent: STJob[] = [];

        for (const job of jobs.data) {
          byStatus[job.jobStatus] = (byStatus[job.jobStatus] || 0) + 1;
          byPriority[job.priority] = (byPriority[job.priority] || 0) + 1;
          if (job.priority === 'Urgent' || job.priority === 'High') urgent.push(job);
        }

        return { date: params.date, total: jobs.totalCount, byStatus, byPriority, urgentJobs: urgent };
      },
    },
  ];
}

// =============================================================================
// DISPATCH TOOLS
// =============================================================================

function createDispatchTools(client: ServiceFusionClient): Tool[] {
  const dispatchPath = () => `/dispatch/v2/tenant/${client.tenantId}`;
  const settingsPath = () => `/settings/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_get_capacity',
      description: 'Get dispatch capacity/availability for a date range',
      inputSchema: z.object({
        startDate: z.string(),
        endDate: z.string(),
        businessUnitId: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Dispatch',
      handler: async (params) => client.get(`${dispatchPath()}/capacity`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_technicians',
      description: 'List all technicians',
      inputSchema: z.object({
        active: z.boolean().optional(),
        businessUnitId: z.number().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Dispatch',
      handler: async (params) => client.get<PaginatedResponse<STTechnician>>(`${settingsPath()}/technicians`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_get_technician',
      description: 'Get technician details',
      inputSchema: z.object({ technicianId: z.number() }),
      requiresApproval: false,
      category: 'Dispatch',
      handler: async (params: { technicianId: number }) => 
        client.get<STTechnician>(`${settingsPath()}/technicians/${params.technicianId}`),
    },
    {
      name: 'servicefusion_list_technician_shifts',
      description: 'List technician shifts (availability, on-call, time off)',
      inputSchema: z.object({
        technicianId: z.number().optional(),
        startsOnOrAfter: z.string().optional(),
        startsOnOrBefore: z.string().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Dispatch',
      handler: async (params) => client.get(`${dispatchPath()}/technician-shifts`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_get_on_call_technician',
      description: 'Find the currently on-call technician',
      inputSchema: z.object({
        businessUnitId: z.number().optional(),
        dateTime: z.string().optional().describe('Check for specific time (ISO format)'),
      }),
      requiresApproval: false,
      category: 'Dispatch',
      handler: async (params: { businessUnitId?: number; dateTime?: string }) => {
        const dateTime = params.dateTime || new Date().toISOString();
        const date = dateTime.split('T')[0];

        const shifts = await client.get<{ data: Array<{ technicianId: number; type: string; start: string; end: string }> }>(
          `${dispatchPath()}/technician-shifts`,
          { startsOnOrAfter: `${date}T00:00:00Z`, startsOnOrBefore: `${date}T23:59:59Z` }
        );

        const now = new Date(dateTime).getTime();
        const onCall = shifts.data.find(s => {
          if (s.type !== 'OnCall') return false;
          return now >= new Date(s.start).getTime() && now <= new Date(s.end).getTime();
        });

        if (!onCall) return { onCall: false, message: 'No technician on-call' };

        const tech = await client.get<STTechnician>(`${settingsPath()}/technicians/${onCall.technicianId}`);
        return { onCall: true, technician: tech, shift: onCall };
      },
    },
    {
      name: 'servicefusion_list_zones',
      description: 'List dispatch zones',
      inputSchema: z.object({ page: z.number().optional(), pageSize: z.number().optional() }),
      requiresApproval: false,
      category: 'Dispatch',
      handler: async (params) => client.get(`${dispatchPath()}/zones`, params as Record<string, unknown>),
    },
  ];
}

// =============================================================================
// PRICEBOOK TOOLS
// =============================================================================

function createPricebookTools(client: ServiceFusionClient): Tool[] {
  const path = () => `/pricebook/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_list_services',
      description: 'List pricebook services',
      inputSchema: z.object({
        active: z.boolean().optional(),
        categoryId: z.number().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Pricebook',
      handler: async (params) => client.get(`${path()}/services`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_materials',
      description: 'List pricebook materials',
      inputSchema: z.object({
        active: z.boolean().optional(),
        vendor: z.string().optional(),
        categoryId: z.number().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Pricebook',
      handler: async (params) => client.get<PaginatedResponse<STPricebookMaterial>>(`${path()}/materials`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_create_material',
      description: 'Create a new pricebook material',
      inputSchema: z.object({
        name: z.string(),
        code: z.string().optional(),
        price: z.number(),
        cost: z.number(),
        vendor: z.string().optional(),
        active: z.boolean().optional().default(true),
      }),
      requiresApproval: true,
      category: 'Pricebook',
      handler: async (params) => client.post(`${path()}/materials`, params),
    },
    {
      name: 'servicefusion_update_material',
      description: 'Update a pricebook material',
      inputSchema: z.object({
        materialId: z.number(),
        name: z.string().optional(),
        price: z.number().optional(),
        cost: z.number().optional(),
        active: z.boolean().optional(),
      }),
      requiresApproval: true,
      category: 'Pricebook',
      handler: async (params: { materialId: number; [key: string]: unknown }) => {
        const { materialId, ...data } = params;
        return client.put(`${path()}/materials/${materialId}`, data);
      },
    },
    {
      name: 'servicefusion_list_equipment',
      description: 'List pricebook equipment',
      inputSchema: z.object({
        active: z.boolean().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Pricebook',
      handler: async (params) => client.get(`${path()}/equipment`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_categories',
      description: 'List pricebook categories',
      inputSchema: z.object({ page: z.number().optional(), pageSize: z.number().optional() }),
      requiresApproval: false,
      category: 'Pricebook',
      handler: async (params) => client.get(`${path()}/categories`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_compare_prices',
      description: 'Compare vendor prices against current pricebook (for Rexel sync analysis)',
      inputSchema: z.object({
        items: z.array(z.object({
          code: z.string(),
          newPrice: z.number(),
          newCost: z.number().optional(),
        })),
      }),
      requiresApproval: false,
      category: 'Pricebook',
      handler: async (params: { items: Array<{ code: string; newPrice: number; newCost?: number }> }) => {
        const materials = await client.get<PaginatedResponse<STPricebookMaterial>>(`${path()}/materials`, { pageSize: 1000 });
        const byCode = new Map(materials.data.map(m => [m.code, m]));

        let increases = 0, decreases = 0, notFound = 0;
        const details = params.items.map(item => {
          const existing = byCode.get(item.code);
          if (!existing) { notFound++; return { code: item.code, found: false, newPrice: item.newPrice }; }
          const change = item.newPrice - existing.price;
          if (change > 0) increases++;
          else if (change < 0) decreases++;
          return { code: item.code, found: true, currentPrice: existing.price, newPrice: item.newPrice, change, changePercent: (change / existing.price) * 100 };
        });

        return { compared: params.items.length, increases, decreases, notFound, details };
      },
    },
  ];
}

// =============================================================================
// ACCOUNTING TOOLS
// =============================================================================

function createAccountingTools(client: ServiceFusionClient): Tool[] {
  const accPath = () => `/accounting/v2/tenant/${client.tenantId}`;
  const salesPath = () => `/sales/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_list_invoices',
      description: 'List invoices',
      inputSchema: z.object({
        jobId: z.number().optional(),
        customerId: z.number().optional(),
        status: z.enum(['Pending', 'Posted', 'Exported', 'Void']).optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Accounting',
      handler: async (params) => client.get<PaginatedResponse<STInvoice>>(`${accPath()}/invoices`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_get_invoice',
      description: 'Get invoice details',
      inputSchema: z.object({ invoiceId: z.number() }),
      requiresApproval: false,
      category: 'Accounting',
      handler: async (params: { invoiceId: number }) => client.get<STInvoice>(`${accPath()}/invoices/${params.invoiceId}`),
    },
    {
      name: 'servicefusion_list_payments',
      description: 'List payments',
      inputSchema: z.object({
        customerId: z.number().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Accounting',
      handler: async (params) => client.get(`${accPath()}/payments`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_estimates',
      description: 'List estimates/quotes',
      inputSchema: z.object({
        jobId: z.number().optional(),
        status: z.enum(['Open', 'Sold', 'Dismissed']).optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Accounting',
      handler: async (params) => client.get(`${salesPath()}/estimates`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_create_estimate',
      description: 'Create a new estimate',
      inputSchema: z.object({
        jobId: z.number(),
        name: z.string(),
        items: z.array(z.object({
          description: z.string(),
          quantity: z.number(),
          unitPrice: z.number(),
        })),
      }),
      requiresApproval: true,
      category: 'Accounting',
      handler: async (params: { jobId: number; name: string; items: unknown[] }) => {
        const { jobId, ...data } = params;
        return client.post(`${salesPath()}/jobs/${jobId}/estimates`, data);
      },
    },
    {
      name: 'servicefusion_sell_estimate',
      description: 'Mark an estimate as sold',
      inputSchema: z.object({
        estimateId: z.number(),
        soldById: z.number().describe('Technician ID'),
      }),
      requiresApproval: true,
      category: 'Accounting',
      handler: async (params: { estimateId: number; soldById: number }) => 
        client.put(`${salesPath()}/estimates/${params.estimateId}/sell`, { soldBy: params.soldById }),
    },
  ];
}

// =============================================================================
// TELECOM TOOLS
// =============================================================================

function createTelecomTools(client: ServiceFusionClient): Tool[] {
  const path = () => `/telecom/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_list_calls',
      description: 'List phone calls',
      inputSchema: z.object({
        direction: z.enum(['Inbound', 'Outbound']).optional(),
        status: z.enum(['Ringing', 'InProgress', 'Completed', 'Missed', 'Voicemail']).optional(),
        createdOnOrAfter: z.string().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Telecom',
      handler: async (params) => client.get<PaginatedResponse<STCall>>(`${path()}/calls`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_get_call',
      description: 'Get call details',
      inputSchema: z.object({ callId: z.number() }),
      requiresApproval: false,
      category: 'Telecom',
      handler: async (params: { callId: number }) => client.get<STCall>(`${path()}/calls/${params.callId}`),
    },
    {
      name: 'servicefusion_get_missed_calls',
      description: 'Get recent missed calls for follow-up',
      inputSchema: z.object({
        since: z.string().optional().describe('ISO date - defaults to 24 hours ago'),
        limit: z.number().optional().default(50),
      }),
      requiresApproval: false,
      category: 'Telecom',
      handler: async (params: { since?: string; limit?: number }) => {
        const since = params.since || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const calls = await client.get<PaginatedResponse<STCall>>(`${path()}/calls`, {
          status: 'Missed',
          createdOnOrAfter: since,
          pageSize: params.limit,
        });
        return { count: calls.data.length, since, calls: calls.data };
      },
    },
    {
      name: 'servicefusion_get_calls_with_recordings',
      description: 'Get completed calls that have recordings (for transcription)',
      inputSchema: z.object({
        since: z.string().optional(),
        limit: z.number().optional().default(20),
      }),
      requiresApproval: false,
      category: 'Telecom',
      handler: async (params: { since?: string; limit?: number }) => {
        const since = params.since || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const calls = await client.get<PaginatedResponse<STCall>>(`${path()}/calls`, {
          status: 'Completed',
          createdOnOrAfter: since,
          pageSize: params.limit,
        });
        const withRecordings = calls.data.filter(c => c.recordingUrl);
        return { count: withRecordings.length, calls: withRecordings };
      },
    },
  ];
}

// =============================================================================
// MEMBERSHIPS TOOLS
// =============================================================================

function createMembershipsTools(client: ServiceFusionClient): Tool[] {
  const path = () => `/memberships/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_list_membership_types',
      description: 'List available membership types/templates',
      inputSchema: z.object({ page: z.number().optional(), pageSize: z.number().optional() }),
      requiresApproval: false,
      category: 'Memberships',
      handler: async (params) => client.get(`${path()}/membership-types`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_customer_memberships',
      description: 'List customer memberships',
      inputSchema: z.object({
        customerId: z.number().optional(),
        status: z.string().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Memberships',
      handler: async (params) => client.get(`${path()}/customer-memberships`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_recurring_services',
      description: 'List recurring services',
      inputSchema: z.object({ page: z.number().optional(), pageSize: z.number().optional() }),
      requiresApproval: false,
      category: 'Memberships',
      handler: async (params) => client.get(`${path()}/recurring-services`, params as Record<string, unknown>),
    },
  ];
}

// =============================================================================
// MARKETING TOOLS
// =============================================================================

function createMarketingTools(client: ServiceFusionClient): Tool[] {
  const path = () => `/marketing/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_list_campaigns',
      description: 'List marketing campaigns',
      inputSchema: z.object({
        active: z.boolean().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Marketing',
      handler: async (params) => client.get(`${path()}/campaigns`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_campaign_categories',
      description: 'List campaign categories',
      inputSchema: z.object({ page: z.number().optional(), pageSize: z.number().optional() }),
      requiresApproval: false,
      category: 'Marketing',
      handler: async (params) => client.get(`${path()}/categories`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_campaign_costs',
      description: 'List campaign costs',
      inputSchema: z.object({
        campaignId: z.number().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Marketing',
      handler: async (params) => client.get(`${path()}/costs`, params as Record<string, unknown>),
    },
  ];
}

// =============================================================================
// SETTINGS TOOLS
// =============================================================================

function createSettingsTools(client: ServiceFusionClient): Tool[] {
  const path = () => `/settings/v2/tenant/${client.tenantId}`;

  return [
    {
      name: 'servicefusion_list_employees',
      description: 'List all employees',
      inputSchema: z.object({
        active: z.boolean().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Settings',
      handler: async (params) => client.get(`${path()}/employees`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_business_units',
      description: 'List business units',
      inputSchema: z.object({
        active: z.boolean().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
      requiresApproval: false,
      category: 'Settings',
      handler: async (params) => client.get(`${path()}/business-units`, params as Record<string, unknown>),
    },
    {
      name: 'servicefusion_list_tag_types',
      description: 'List tag types',
      inputSchema: z.object({ page: z.number().optional(), pageSize: z.number().optional() }),
      requiresApproval: false,
      category: 'Settings',
      handler: async (params) => client.get(`${path()}/tag-types`, params as Record<string, unknown>),
    },
  ];
}

// =============================================================================
// EXPORT ALL TOOLS
// =============================================================================

export function createAllTools(client: ServiceFusionClient): Tool[] {
  return [
    ...createCrmTools(client),
    ...createJobsTools(client),
    ...createDispatchTools(client),
    ...createPricebookTools(client),
    ...createAccountingTools(client),
    ...createTelecomTools(client),
    ...createMembershipsTools(client),
    ...createMarketingTools(client),
    ...createSettingsTools(client),
  ];
}

export function getToolByName(tools: Tool[], name: string): Tool | undefined {
  return tools.find(t => t.name === name);
}

export function getToolsByCategory(tools: Tool[], category: string): Tool[] {
  return tools.filter(t => t.category === category);
}

export function getProtectedTools(tools: Tool[]): Tool[] {
  return tools.filter(t => t.requiresApproval);
}

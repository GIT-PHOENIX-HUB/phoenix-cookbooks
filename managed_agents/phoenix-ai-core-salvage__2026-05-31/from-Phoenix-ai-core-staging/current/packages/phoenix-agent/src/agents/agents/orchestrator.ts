import { createLogger, logApproval, type IncomingCall, type ExtractedCustomerData, type AgentDecision } from '@phoenix/shared';
import { getCallProcessor } from '../processors/call-processor.js';
import { getCustomerResolutionAgent } from './customer-resolution.js';
import { getSmartSchedulingAgent } from './smart-scheduling.js';
import type { ServiceFusionClient } from '@phoenix/servicefusion-mcp';

const logger = createLogger('orchestrator');

export class OrchestratorAgent {
  private stClient: ServiceFusionClient | null = null;
  private callProcessor = getCallProcessor();
  private initialized = false;

  private async ensureInitialized(): Promise<ServiceFusionClient> {
    if (!this.stClient) {
      const { getClient } = await import('@phoenix/servicefusion-mcp');
      this.stClient = getClient();
      await this.stClient.initialize();
    }
    return this.stClient;
  }

  async processCompletedCall(call: IncomingCall): Promise<AgentDecision> {
    logger.info({ callId: call.callId }, 'Processing completed call');
    try {
      const { transcript, extractedData } = await this.callProcessor.processCall(call);
      const customerResolver = await getCustomerResolutionAgent();
      const customerResolution = await customerResolver.resolve(extractedData);

      if (customerResolution.decision === 'existing' && customerResolution.selectedCustomerId && customerResolution.selectedLocationId) {
        const schedulingAgent = await getSmartSchedulingAgent();
        const scheduling = await schedulingAgent.findOptimalSlots({
          customerId: customerResolution.selectedCustomerId,
          locationId: customerResolution.selectedLocationId,
          serviceDescription: extractedData.serviceNeeded,
          urgency: extractedData.urgency,
        });
        if (scheduling.recommended.length > 0) {
          const slot = scheduling.recommended[0];
          return { action: 'schedule_job', customerId: customerResolution.selectedCustomerId, locationId: customerResolution.selectedLocationId, schedulingSlot: slot, notes: `Recommended: ${slot.technicianName} on ${slot.date} at ${slot.startTime}`, confidence: extractedData.confidence.overall };
        }
      }

      if (customerResolution.decision === 'new') {
        return { action: 'create_customer', notes: `New customer: ${extractedData.firstName} ${extractedData.lastName}`, confidence: extractedData.confidence.overall };
      }

      return { action: 'needs_review', notes: customerResolution.reason, confidence: extractedData.confidence.overall };
    } catch (error) {
      return { action: 'escalate', notes: `Error: ${error instanceof Error ? error.message : 'Unknown'}`, confidence: 0 };
    }
  }

  async createCustomer(data: ExtractedCustomerData, approvedBy: string): Promise<{ customerId: number; locationId: number }> {
    logApproval(logger, 'create_customer', approvedBy, { name: `${data.firstName} ${data.lastName}` });

    const stClient = await this.ensureInitialized();
    const customerName = data.companyName || `${data.firstName} ${data.lastName}`.trim();

    try {
      // Step 1: Create the customer
      logger.info({ name: customerName, type: data.customerType }, 'Creating customer');
      const customer = await stClient.post<{ id: number }>(`/crm/v2/tenant/${stClient.tenantId}/customers`, {
        name: customerName,
        type: data.customerType,
      });

      if (!customer?.id) {
        throw new Error('Service Fusion returned empty customer ID');
      }

      // Step 2: Create a location for the customer
      const locationPayload: Record<string, unknown> = {
        customerId: customer.id,
        name: 'Primary',
      };

      // Add address if extracted
      if (data.address && (data.address.street || data.address.city)) {
        locationPayload.address = {
          street: data.address.street || '',
          unit: data.address.unit || '',
          city: data.address.city || '',
          state: data.address.state || 'AZ', // Default to Arizona for Phoenix Electric
          zip: data.address.zip || '',
          country: 'USA',
        };
      }

      // Add contacts if we have phone/email
      const contacts: Array<{ type: string; value: string }> = [];
      if (data.phone) {
        contacts.push({ type: 'Phone', value: data.phone });
      }
      if (data.email) {
        contacts.push({ type: 'Email', value: data.email });
      }
      if (contacts.length > 0) {
        locationPayload.contacts = contacts;
      }

      logger.info({ customerId: customer.id }, 'Creating location for customer');
      const location = await stClient.post<{ id: number }>(
        `/crm/v2/tenant/${stClient.tenantId}/locations`,
        locationPayload
      );

      if (!location?.id) {
        logger.error({ customerId: customer.id }, 'Failed to create location - no ID returned');
        // Customer was created but location failed - return customer with locationId 0 and log for manual follow-up
        return { customerId: customer.id, locationId: 0 };
      }

      logger.info({ customerId: customer.id, locationId: location.id }, 'Customer and location created successfully');
      return { customerId: customer.id, locationId: location.id };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error({ error: errorMessage, customerName }, 'Failed to create customer');
      throw new Error(`Customer creation failed: ${errorMessage}`);
    }
  }
}

let instance: OrchestratorAgent | null = null;
export function getOrchestrator(): OrchestratorAgent {
  if (!instance) instance = new OrchestratorAgent();
  return instance;
}

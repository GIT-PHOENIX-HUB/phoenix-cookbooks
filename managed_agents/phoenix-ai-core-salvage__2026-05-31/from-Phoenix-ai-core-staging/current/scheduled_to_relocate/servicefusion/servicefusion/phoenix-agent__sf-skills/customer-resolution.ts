import Fuse from 'fuse.js';
import { createLogger } from '@phoenix/shared';
import type { ExtractedCustomerData, CustomerMatch, CustomerResolution, STCustomer, STLocation } from '@phoenix/shared';
import type { ServiceFusionClient } from '@phoenix/servicefusion-mcp';

const logger = createLogger('customer-resolution');

// Confidence thresholds
const HIGH_CONFIDENCE_THRESHOLD = 0.85;
const MEDIUM_CONFIDENCE_THRESHOLD = 0.6;

// =============================================================================
// Customer Resolution Agent
// =============================================================================

export class CustomerResolutionAgent {
  private customerCache: STCustomer[] = [];
  private fuse: Fuse<STCustomer> | null = null;
  private lastCacheUpdate = 0;
  private cacheMaxAge = 2 * 60 * 1000; // 2 minutes (reduced from 5 to prevent stale data)

  constructor(
    private fetchCustomers: () => Promise<STCustomer[]>,
    private stClient: ServiceFusionClient
  ) {}

  // ---------------------------------------------------------------------------
  // Location Fetching
  // ---------------------------------------------------------------------------
  private async fetchPrimaryLocation(customerId: number): Promise<number | undefined> {
    try {
      const response = await this.stClient.get<{ data: STLocation[] }>(
        `/crm/v2/tenant/${this.stClient.tenantId}/locations`,
        { customerId: customerId.toString(), pageSize: '1', active: 'true' }
      );
      if (response.data && response.data.length > 0) {
        logger.debug({ customerId, locationId: response.data[0].id }, 'Found primary location');
        return response.data[0].id;
      }
      logger.warn({ customerId }, 'No locations found for customer');
      return undefined;
    } catch (error) {
      logger.error({ customerId, error: error instanceof Error ? error.message : 'Unknown' }, 'Failed to fetch location');
      return undefined;
    }
  }

  // ---------------------------------------------------------------------------
  // Cache Management
  // ---------------------------------------------------------------------------
  private async ensureCache(): Promise<void> {
    const now = Date.now();
    if (this.customerCache.length > 0 && now - this.lastCacheUpdate < this.cacheMaxAge) {
      return;
    }

    logger.info('Refreshing customer cache');
    this.customerCache = await this.fetchCustomers();
    this.lastCacheUpdate = now;

    // Initialize Fuse for fuzzy searching
    this.fuse = new Fuse(this.customerCache, {
      keys: [
        { name: 'name', weight: 0.4 },
        { name: 'email', weight: 0.3 },
        { name: 'phoneNumber', weight: 0.3 },
      ],
      threshold: 0.4,
      includeScore: true,
    });

    logger.info({ customerCount: this.customerCache.length }, 'Customer cache refreshed');
  }

  // ---------------------------------------------------------------------------
  // Resolution Strategies
  // ---------------------------------------------------------------------------

  private async searchByPhone(phone: string): Promise<CustomerMatch | null> {
    await this.ensureCache();

    // Normalize phone (remove non-digits)
    const normalized = phone.replace(/\D/g, '');
    const last10 = normalized.slice(-10);

    const match = this.customerCache.find((c) => {
      if (!c.phoneNumber) return false;
      const custPhone = c.phoneNumber.replace(/\D/g, '');
      return custPhone.endsWith(last10) || last10.endsWith(custPhone.slice(-10));
    });

    if (match) {
      return {
        customerId: match.id,
        matchScore: 0.98, // High confidence for phone match
        matchedOn: ['phone'],
        customer: {
          id: match.id,
          name: match.name,
          type: match.type,
          phone: match.phoneNumber,
          email: match.email,
        },
      };
    }

    return null;
  }

  private async searchByEmail(email: string): Promise<CustomerMatch[]> {
    await this.ensureCache();

    const normalizedEmail = email.toLowerCase().trim();
    const matches: CustomerMatch[] = [];

    for (const customer of this.customerCache) {
      if (customer.email?.toLowerCase() === normalizedEmail) {
        matches.push({
          customerId: customer.id,
          matchScore: 0.95,
          matchedOn: ['email'],
          customer: {
            id: customer.id,
            name: customer.name,
            type: customer.type,
            phone: customer.phoneNumber,
            email: customer.email,
          },
        });
      }
    }

    return matches;
  }

  private async searchByName(extracted: ExtractedCustomerData): Promise<CustomerMatch[]> {
    await this.ensureCache();
    if (!this.fuse) return [];

    // Build search string
    const searchParts: string[] = [];
    if (extracted.firstName) searchParts.push(extracted.firstName);
    if (extracted.lastName) searchParts.push(extracted.lastName);
    if (extracted.companyName) searchParts.push(extracted.companyName);

    if (searchParts.length === 0) return [];

    const searchStr = searchParts.join(' ');
    const results = this.fuse.search(searchStr);

    return results.slice(0, 5).map((result) => ({
      customerId: result.item.id,
      matchScore: 1 - (result.score || 0), // Fuse score is distance, convert to similarity
      matchedOn: ['name'] as ('phone' | 'email' | 'name' | 'address')[],
      customer: {
        id: result.item.id,
        name: result.item.name,
        type: result.item.type,
        phone: result.item.phoneNumber,
        email: result.item.email,
      },
    }));
  }

  // ---------------------------------------------------------------------------
  // Main Resolution Logic
  // ---------------------------------------------------------------------------

  async resolve(extracted: ExtractedCustomerData): Promise<CustomerResolution> {
    logger.info('Resolving customer');
    const matches: CustomerMatch[] = [];

    // Strategy 1: Exact phone match (highest confidence)
    if (extracted.phone) {
      const phoneMatch = await this.searchByPhone(extracted.phone);
      if (phoneMatch) {
        matches.push(phoneMatch);
      }
    }

    // Strategy 2: Email match
    if (extracted.email) {
      const emailMatches = await this.searchByEmail(extracted.email);
      matches.push(...emailMatches);
    }

    // Strategy 3: Name fuzzy match
    if (extracted.firstName || extracted.lastName || extracted.companyName) {
      const nameMatches = await this.searchByName(extracted);
      matches.push(...nameMatches);
    }

    // Deduplicate and sort by score
    const uniqueMatches = new Map<number, CustomerMatch>();
    for (const match of matches) {
      const existing = uniqueMatches.get(match.customerId);
      if (!existing || existing.matchScore < match.matchScore) {
        // Merge matchedOn fields if same customer
        if (existing) {
          match.matchedOn = [...new Set([...existing.matchedOn, ...match.matchedOn])];
          // Boost score for multiple match types
          match.matchScore = Math.min(0.99, match.matchScore + 0.1);
        }
        uniqueMatches.set(match.customerId, match);
      }
    }

    const sorted = Array.from(uniqueMatches.values()).sort((a, b) => b.matchScore - a.matchScore);

    // Make decision
    if (sorted.length === 0) {
      logger.info('No matches found - new customer');
      return {
        decision: 'new',
        matches: [],
        reason: 'No existing customers matched the provided information',
      };
    }

    const best = sorted[0];

    if (best.matchScore >= HIGH_CONFIDENCE_THRESHOLD) {
      const locationId = await this.fetchPrimaryLocation(best.customerId);
      logger.info({ customerId: best.customerId, locationId, score: best.matchScore }, 'High-confidence match');
      return {
        decision: 'existing',
        matches: sorted,
        selectedCustomerId: best.customerId,
        selectedLocationId: locationId,
        reason: `High-confidence match on ${best.matchedOn.join(', ')} (${Math.round(best.matchScore * 100)}%)`,
      };
    }

    if (best.matchScore >= MEDIUM_CONFIDENCE_THRESHOLD) {
      const locationId = await this.fetchPrimaryLocation(best.customerId);
      logger.info({ customerId: best.customerId, locationId, score: best.matchScore }, 'Medium-confidence - needs review');
      return {
        decision: 'needs-review',
        matches: sorted,
        selectedCustomerId: best.customerId,
        selectedLocationId: locationId,
        reason: `Possible match found (${Math.round(best.matchScore * 100)}% confidence) - manual review recommended`,
      };
    }

    logger.info('Low-confidence matches - treating as new');
    return {
      decision: 'new',
      matches: sorted,
      reason: 'Existing customers found but confidence too low for automatic matching',
    };
  }
}

// Singleton factory function with proper async locking
let instance: CustomerResolutionAgent | null = null;
let initPromise: Promise<CustomerResolutionAgent> | null = null;

export async function getCustomerResolutionAgent(): Promise<CustomerResolutionAgent> {
  if (instance) return instance;

  // Prevent race condition - use single initialization promise
  if (!initPromise) {
    initPromise = (async () => {
      const { getClient } = await import('@phoenix/servicefusion-mcp');
      const stClient = getClient();
      await stClient.initialize();

      const agent = new CustomerResolutionAgent(
        async () => {
          // TODO: Implement pagination for >1000 customers
          const response = await stClient.get<{ data: STCustomer[] }>(
            `/crm/v2/tenant/${stClient.tenantId}/customers`,
            { pageSize: '1000', active: 'true' }
          );
          return response.data || [];
        },
        stClient
      );

      instance = agent;
      return agent;
    })();
  }

  return initPromise;
}

// For testing - reset singleton
export function resetCustomerResolutionAgent(): void {
  instance = null;
  initPromise = null;
}

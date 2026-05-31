import type { ServiceFusionClient } from '@phoenix/servicefusion-mcp';
import { createLogger, type SchedulingSlot, type SchedulingRecommendation, type STLocation } from '@phoenix/shared';

const logger = createLogger('smart-scheduling');

// =============================================================================
// Configuration Constants
// =============================================================================

// Default Phoenix Electric office location (central Phoenix)
const PHOENIX_DEFAULT_LOCATION = { latitude: 33.4484, longitude: -112.0740 };

// Scoring weights for slot ranking
const SCORING_WEIGHTS = {
  travelDistance: 0.25,      // Closer is better
  urgencyMatch: 0.30,        // How well slot matches urgency
  timeOfDayPreference: 0.20, // Morning slots preferred for electricians
  technicianWorkload: 0.15,  // Balance workload across techs
  customerPreference: 0.10,  // Match preferred time windows
};

// Urgency date ranges (days from now)
const URGENCY_DATE_RANGES = {
  emergency: 1,
  urgent: 2,
  standard: 5,
  flexible: 14,
};

// =============================================================================
// Types
// =============================================================================

interface SchedulingRequest {
  customerId: number;
  locationId: number;
  serviceDescription?: string;
  urgency: 'emergency' | 'urgent' | 'standard' | 'flexible';
  preferredWindows?: Array<{ date: string; startTime: string; endTime: string; preference: string }>;
}

interface TechCapacity {
  technicianId: number;
  technicianName: string;
  date: string;
  availableSlots: Array<{ start: string; end: string }>;
}

interface TechAvailability {
  technicianId: number;
  technicianName: string;
  date: string;
  slots: Array<{ start: string; end: string }>;
}

export class SmartSchedulingAgent {
  private stClient: ServiceFusionClient;

  constructor(stClient: ServiceFusionClient) {
    this.stClient = stClient;
  }

  // ===========================================================================
  // Public API
  // ===========================================================================

  async findOptimalSlots(request: SchedulingRequest): Promise<SchedulingRecommendation> {
    logger.info({ customerId: request.customerId, locationId: request.locationId, urgency: request.urgency }, 'Finding optimal slots');

    try {
      const jobLocation = await this.getJobLocation(request.locationId);
      const dateRange = this.getDateRange(request.urgency);

      logger.debug({ dateRange, jobLocation }, 'Searching for availability');

      const availability = await this.getTechnicianAvailability(dateRange.start, dateRange.end);

      if (availability.length === 0) {
        logger.warn({ dateRange }, 'No technician availability found');
        return { recommended: [], alternatives: [] };
      }

      const scoredSlots = this.scoreSlots(availability, jobLocation, request);
      const sorted = scoredSlots.sort((a, b) => b.score - a.score);

      logger.info({ totalSlots: sorted.length, topScore: sorted[0]?.score }, 'Slot scoring complete');

      return {
        recommended: sorted.slice(0, 3),
        alternatives: sorted.slice(3, 6),
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error({ error: errorMessage, request }, 'Failed to find optimal slots');
      throw new Error(`Scheduling failed: ${errorMessage}`);
    }
  }

  // ===========================================================================
  // Location Lookup
  // ===========================================================================

  private async getJobLocation(locationId: number): Promise<{ latitude: number; longitude: number }> {
    try {
      const location = await this.stClient.get<STLocation>(
        `/crm/v2/tenant/${this.stClient.tenantId}/locations/${locationId}`
      );

      if (location.address?.latitude && location.address?.longitude) {
        logger.debug({ locationId, coords: { lat: location.address.latitude, lng: location.address.longitude } }, 'Location found');
        return { latitude: location.address.latitude, longitude: location.address.longitude };
      }

      logger.warn({ locationId }, 'Location found but missing coordinates, using Phoenix default');
      return PHOENIX_DEFAULT_LOCATION;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.warn({ locationId, error: errorMessage }, 'Location lookup failed, using Phoenix default');
      return PHOENIX_DEFAULT_LOCATION;
    }
  }

  // ===========================================================================
  // Date Range Calculation
  // ===========================================================================

  private getDateRange(urgency: SchedulingRequest['urgency']): { start: string; end: string } {
    const now = new Date();
    const end = new Date(now);

    const daysToAdd = URGENCY_DATE_RANGES[urgency] || URGENCY_DATE_RANGES.standard;
    end.setDate(end.getDate() + daysToAdd);

    return {
      start: now.toISOString().split('T')[0],
      end: end.toISOString().split('T')[0],
    };
  }

  // ===========================================================================
  // Technician Availability
  // ===========================================================================

  private async getTechnicianAvailability(startDate: string, endDate: string): Promise<TechAvailability[]> {
    try {
      const capacity = await this.stClient.get<{ data: TechCapacity[] }>(
        `/dispatch/v2/tenant/${this.stClient.tenantId}/capacity`,
        { startDate, endDate }
      );

      if (!capacity.data || capacity.data.length === 0) {
        logger.warn({ startDate, endDate }, 'No capacity data returned from Service Fusion');
        return [];
      }

      const availability = capacity.data.map((t: TechCapacity) => ({
        technicianId: t.technicianId,
        technicianName: t.technicianName,
        date: t.date,
        slots: t.availableSlots || [],
      }));

      logger.debug({ techCount: availability.length, startDate, endDate }, 'Technician availability fetched');
      return availability;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error({ error: errorMessage, startDate, endDate }, 'Failed to fetch technician availability');
      // Return empty array but don't throw - caller can handle no availability
      return [];
    }
  }

  // ===========================================================================
  // Slot Scoring Algorithm
  // ===========================================================================

  private scoreSlots(
    availability: TechAvailability[],
    jobLocation: { latitude: number; longitude: number },
    request: SchedulingRequest
  ): SchedulingSlot[] {
    const slots: SchedulingSlot[] = [];
    const today = new Date();

    for (const tech of availability) {
      for (const slot of tech.slots) {
        // Calculate travel metrics (simplified - would use routing API in production)
        const { distanceKm, travelTimeMinutes } = this.estimateTravel(jobLocation);

        // Calculate composite score
        const score = this.calculateScore({
          distanceKm,
          slotDate: tech.date,
          slotStartTime: slot.start,
          urgency: request.urgency,
          preferredWindows: request.preferredWindows,
          today,
        });

        slots.push({
          technicianId: tech.technicianId,
          technicianName: tech.technicianName,
          date: tech.date,
          startTime: slot.start,
          endTime: slot.end,
          travelTimeMinutes,
          distanceKm,
          score,
        });
      }
    }

    return slots;
  }

  private estimateTravel(jobLocation: { latitude: number; longitude: number }): { distanceKm: number; travelTimeMinutes: number } {
    // Calculate distance from Phoenix office (simplified Haversine)
    const R = 6371; // Earth radius in km
    const dLat = this.toRad(jobLocation.latitude - PHOENIX_DEFAULT_LOCATION.latitude);
    const dLon = this.toRad(jobLocation.longitude - PHOENIX_DEFAULT_LOCATION.longitude);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(PHOENIX_DEFAULT_LOCATION.latitude)) *
        Math.cos(this.toRad(jobLocation.latitude)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceKm = Math.round(R * c * 10) / 10;

    // Estimate travel time (35 mph average in Phoenix metro)
    const travelTimeMinutes = Math.round((distanceKm / 56) * 60); // 56 km/h ≈ 35 mph

    return { distanceKm, travelTimeMinutes };
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  private calculateScore(params: {
    distanceKm: number;
    slotDate: string;
    slotStartTime: string;
    urgency: SchedulingRequest['urgency'];
    preferredWindows?: SchedulingRequest['preferredWindows'];
    today: Date;
  }): number {
    const { distanceKm, slotDate, slotStartTime, urgency, preferredWindows, today } = params;

    // 1. Distance score (0-100): Closer is better, max 50km
    const distanceScore = Math.max(0, 100 - (distanceKm / 50) * 100);

    // 2. Urgency match score (0-100): Earlier slots score higher for urgent jobs
    // Compare dates only (not times) to avoid timezone issues
    const slotDateObj = new Date(slotDate + 'T00:00:00');
    const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const daysFromNow = Math.round((slotDateObj.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
    let urgencyScore = 100;
    if (urgency === 'emergency') {
      urgencyScore = daysFromNow === 0 ? 100 : daysFromNow === 1 ? 50 : 20;
    } else if (urgency === 'urgent') {
      urgencyScore = daysFromNow <= 1 ? 100 : daysFromNow <= 2 ? 70 : 40;
    } else if (urgency === 'standard') {
      urgencyScore = 80; // Any slot in range is good
    } else {
      urgencyScore = 90; // Flexible - all slots acceptable
    }

    // 3. Time of day preference (0-100): Morning slots preferred for electricians
    const hour = parseInt(slotStartTime.split(':')[0], 10) || 8;
    let timeScore: number;
    if (hour >= 7 && hour <= 10) {
      timeScore = 100; // Prime morning hours
    } else if (hour >= 10 && hour <= 14) {
      timeScore = 80; // Late morning / early afternoon
    } else if (hour >= 14 && hour <= 17) {
      timeScore = 60; // Afternoon
    } else {
      timeScore = 40; // Early morning or evening
    }

    // 4. Customer preference match (0-100)
    let preferenceScore = 70; // Default if no preferences
    if (preferredWindows && preferredWindows.length > 0) {
      for (const window of preferredWindows) {
        if (window.date === slotDate) {
          // Check if slot overlaps with preferred window
          if (slotStartTime >= window.startTime && slotStartTime <= window.endTime) {
            if (window.preference === 'preferred') preferenceScore = 100;
            else if (window.preference === 'acceptable') preferenceScore = 80;
            else preferenceScore = 60;
            break;
          }
        }
      }
    }

    // 5. Workload balance (simplified - would use tech's current job count in production)
    const workloadScore = 75; // Placeholder - would calculate based on tech utilization

    // Calculate weighted composite score
    const compositeScore = Math.round(
      distanceScore * SCORING_WEIGHTS.travelDistance +
      urgencyScore * SCORING_WEIGHTS.urgencyMatch +
      timeScore * SCORING_WEIGHTS.timeOfDayPreference +
      workloadScore * SCORING_WEIGHTS.technicianWorkload +
      preferenceScore * SCORING_WEIGHTS.customerPreference
    );

    return Math.min(100, Math.max(0, compositeScore));
  }
}

// Singleton factory with proper async locking
let instance: SmartSchedulingAgent | null = null;
let initPromise: Promise<SmartSchedulingAgent> | null = null;

export async function getSmartSchedulingAgent(): Promise<SmartSchedulingAgent> {
  if (instance) return instance;

  // Prevent race condition - use single initialization promise
  if (!initPromise) {
    initPromise = (async () => {
      const { getClient } = await import('@phoenix/servicefusion-mcp');
      const stClient = getClient();
      await stClient.initialize();

      const agent = new SmartSchedulingAgent(stClient);
      instance = agent;
      return agent;
    })();
  }

  return initPromise;
}

// For testing - reset singleton
export function resetSmartSchedulingAgent(): void {
  instance = null;
  initPromise = null;
}

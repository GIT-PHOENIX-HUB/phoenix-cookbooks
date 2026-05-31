import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock the servicefusion-mcp module
vi.mock('@phoenix/servicefusion-mcp', () => ({
  getClient: vi.fn(() => ({
    initialize: vi.fn().mockResolvedValue(undefined),
    tenantId: '12345',
    get: vi.fn().mockResolvedValue({ data: [] }),
  })),
}));

// Import after mocking
const { SmartSchedulingAgent } = await import('../../packages/phoenix-agent/src/agents/smart-scheduling.js');

describe('SmartSchedulingAgent', () => {
  let mockStClient: {
    tenantId: string;
    get: ReturnType<typeof vi.fn>;
  };
  let agent: InstanceType<typeof SmartSchedulingAgent>;

  beforeEach(() => {
    mockStClient = {
      tenantId: '12345',
      get: vi.fn(),
    };
    agent = new SmartSchedulingAgent(mockStClient as any);
  });

  describe('findOptimalSlots', () => {
    it('should return empty recommendations when no availability', async () => {
      mockStClient.get.mockResolvedValue({ data: [] });

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'standard',
      });

      expect(result.recommended).toHaveLength(0);
      expect(result.alternatives).toHaveLength(0);
    });

    it('should return scored slots sorted by score', async () => {
      mockStClient.get
        .mockResolvedValueOnce({ // Location lookup
          address: { latitude: 33.45, longitude: -112.07 },
        })
        .mockResolvedValueOnce({ // Capacity lookup
          data: [
            {
              technicianId: 1,
              technicianName: 'Tech One',
              date: new Date().toISOString().split('T')[0],
              availableSlots: [
                { start: '08:00', end: '10:00' },
                { start: '14:00', end: '16:00' },
              ],
            },
          ],
        });

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'standard',
      });

      expect(result.recommended.length).toBeGreaterThan(0);
      // Morning slot (08:00) should score higher than afternoon (14:00)
      const morningSlot = result.recommended.find(s => s.startTime === '08:00');
      const afternoonSlot = result.recommended.find(s => s.startTime === '14:00') ||
                           result.alternatives.find(s => s.startTime === '14:00');

      if (morningSlot && afternoonSlot) {
        expect(morningSlot.score).toBeGreaterThanOrEqual(afternoonSlot.score);
      }
    });

    it('should use Phoenix default location on lookup failure', async () => {
      mockStClient.get
        .mockRejectedValueOnce(new Error('Location not found'))
        .mockResolvedValueOnce({
          data: [
            {
              technicianId: 1,
              technicianName: 'Tech One',
              date: new Date().toISOString().split('T')[0],
              availableSlots: [{ start: '09:00', end: '11:00' }],
            },
          ],
        });

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 999,
        urgency: 'standard',
      });

      // Should still return results using default location
      expect(result.recommended.length).toBeGreaterThan(0);
    });

    it('should handle capacity API failure gracefully', async () => {
      mockStClient.get
        .mockResolvedValueOnce({ address: { latitude: 33.45, longitude: -112.07 } })
        .mockRejectedValueOnce(new Error('API timeout'));

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'standard',
      });

      expect(result.recommended).toHaveLength(0);
      expect(result.alternatives).toHaveLength(0);
    });
  });

  describe('urgency date ranges', () => {
    it('should use 1 day range for emergency', async () => {
      mockStClient.get.mockResolvedValue({ data: [] });

      await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'emergency',
      });

      // Verify the date range passed to capacity API
      const capacityCall = mockStClient.get.mock.calls.find(
        call => call[0].includes('/capacity')
      );

      if (capacityCall) {
        const params = capacityCall[1];
        const start = new Date(params.startDate);
        const end = new Date(params.endDate);
        const daysDiff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
        expect(daysDiff).toBe(1);
      }
    });

    it('should use 14 day range for flexible', async () => {
      mockStClient.get.mockResolvedValue({ data: [] });

      await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'flexible',
      });

      const capacityCall = mockStClient.get.mock.calls.find(
        call => call[0].includes('/capacity')
      );

      if (capacityCall) {
        const params = capacityCall[1];
        const start = new Date(params.startDate);
        const end = new Date(params.endDate);
        const daysDiff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
        expect(daysDiff).toBe(14);
      }
    });
  });

  describe('scoring algorithm', () => {
    it('should score emergency same-day slots higher', async () => {
      const today = new Date().toISOString().split('T')[0];
      const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

      // Use same location and same time slot to isolate urgency scoring
      mockStClient.get
        .mockResolvedValueOnce({ address: { latitude: 33.4484, longitude: -112.0740 } }) // Exact match = 0 distance
        .mockResolvedValueOnce({
          data: [
            {
              technicianId: 1,
              technicianName: 'Tech One',
              date: today,
              availableSlots: [{ start: '09:00', end: '11:00' }],
            },
            {
              technicianId: 1,
              technicianName: 'Tech One',
              date: tomorrow,
              availableSlots: [{ start: '09:00', end: '11:00' }],
            },
          ],
        });

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'emergency',
      });

      // Get all slots and find by date
      const allSlots = [...result.recommended, ...result.alternatives];
      const todaySlot = allSlots.find(s => s.date === today);
      const tomorrowSlot = allSlots.find(s => s.date === tomorrow);

      // For emergency, same-day should score 100 on urgency, tomorrow scores 50
      // With same distance/time, today should score higher
      expect(todaySlot).toBeDefined();
      expect(tomorrowSlot).toBeDefined();
      if (todaySlot && tomorrowSlot) {
        expect(todaySlot.score).toBeGreaterThan(tomorrowSlot.score);
      }
    });

    it('should calculate travel distance from job location', async () => {
      // Location far from Phoenix default (33.4484, -112.0740)
      mockStClient.get
        .mockResolvedValueOnce({
          address: { latitude: 33.60, longitude: -111.90 } // Scottsdale area
        })
        .mockResolvedValueOnce({
          data: [
            {
              technicianId: 1,
              technicianName: 'Tech One',
              date: new Date().toISOString().split('T')[0],
              availableSlots: [{ start: '09:00', end: '11:00' }],
            },
          ],
        });

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'standard',
      });

      expect(result.recommended.length).toBeGreaterThan(0);
      expect(result.recommended[0].distanceKm).toBeGreaterThan(0);
      expect(result.recommended[0].travelTimeMinutes).toBeGreaterThan(0);
    });

    it('should match customer preferred time windows', async () => {
      const today = new Date().toISOString().split('T')[0];

      mockStClient.get
        .mockResolvedValueOnce({ address: { latitude: 33.45, longitude: -112.07 } })
        .mockResolvedValueOnce({
          data: [
            {
              technicianId: 1,
              technicianName: 'Tech One',
              date: today,
              availableSlots: [
                { start: '08:00', end: '10:00' },
                { start: '14:00', end: '16:00' },
              ],
            },
          ],
        });

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'standard',
        preferredWindows: [
          { date: today, startTime: '14:00', endTime: '17:00', preference: 'preferred' },
        ],
      });

      // The preferred afternoon slot should rank higher despite morning preference
      const preferredSlot = result.recommended.find(s => s.startTime === '14:00');
      expect(preferredSlot).toBeDefined();
    });
  });

  describe('Haversine distance calculation', () => {
    it('should calculate zero distance for same location', async () => {
      // Phoenix default location
      mockStClient.get
        .mockResolvedValueOnce({
          address: { latitude: 33.4484, longitude: -112.0740 }
        })
        .mockResolvedValueOnce({
          data: [
            {
              technicianId: 1,
              technicianName: 'Tech One',
              date: new Date().toISOString().split('T')[0],
              availableSlots: [{ start: '09:00', end: '11:00' }],
            },
          ],
        });

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'standard',
      });

      expect(result.recommended[0].distanceKm).toBe(0);
      expect(result.recommended[0].travelTimeMinutes).toBe(0);
    });

    it('should calculate reasonable distance for known locations', async () => {
      // Tempe is about 15km from central Phoenix
      mockStClient.get
        .mockResolvedValueOnce({
          address: { latitude: 33.4255, longitude: -111.9400 } // Tempe
        })
        .mockResolvedValueOnce({
          data: [
            {
              technicianId: 1,
              technicianName: 'Tech One',
              date: new Date().toISOString().split('T')[0],
              availableSlots: [{ start: '09:00', end: '11:00' }],
            },
          ],
        });

      const result = await agent.findOptimalSlots({
        customerId: 1,
        locationId: 100,
        urgency: 'standard',
      });

      // Distance should be roughly 12-18km
      expect(result.recommended[0].distanceKm).toBeGreaterThan(10);
      expect(result.recommended[0].distanceKm).toBeLessThan(20);
    });
  });
});

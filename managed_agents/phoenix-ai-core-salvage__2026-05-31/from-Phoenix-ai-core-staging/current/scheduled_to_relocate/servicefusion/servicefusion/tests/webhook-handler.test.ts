import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import crypto from 'crypto';

// Set webhook secret BEFORE importing the module
const TEST_WEBHOOK_SECRET = 'test-webhook-secret-12345';
process.env.SERVICEFUSION_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

// Mock the servicefusion-mcp module
vi.mock('@phoenix/servicefusion-mcp', () => ({
  getClient: vi.fn(() => ({
    initialize: vi.fn().mockResolvedValue(undefined),
    tenantId: '12345',
    healthCheck: vi.fn().mockResolvedValue(true),
  })),
}));

// Helper to generate valid HMAC signature
function signPayload(payload: object): string {
  const body = JSON.stringify(payload);
  return crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(body).digest('hex');
}

// Mock the orchestrator
vi.mock('../../packages/phoenix-agent/src/agents/orchestrator.js', () => ({
  getOrchestrator: vi.fn(() => ({
    processCompletedCall: vi.fn().mockResolvedValue({
      action: 'schedule_job',
      notes: 'Test decision',
      confidence: 0.9,
    }),
  })),
}));

// Import after mocking
const { createWebhookServer } = await import('../../packages/phoenix-agent/src/webhooks/handler.js');

describe('Webhook Handler', () => {
  let app: express.Application;

  beforeEach(() => {
    app = createWebhookServer(3000);
  });

  describe('Health Endpoints', () => {
    it('GET /health should return ok', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ok');
    });

    it('GET /ready should return health status', async () => {
      const response = await request(app).get('/ready');

      // In test environment without real ST credentials, may return 503
      expect([200, 503]).toContain(response.status);
      expect(response.body).toHaveProperty('status');
    });

    it('GET /webhooks/health should return detailed health info', async () => {
      const response = await request(app).get('/webhooks/health');

      // May return 503 in test env without ST credentials, but should still have health info
      expect([200, 503]).toContain(response.status);
      expect(response.body).toHaveProperty('status');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('uptime');
      expect(response.body).toHaveProperty('checks');
      expect(response.body.checks).toHaveProperty('webhookSecret');
    });
  });

  describe('Security Headers', () => {
    it('should include security headers in response', async () => {
      const response = await request(app).get('/health');

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['x-xss-protection']).toBe('1; mode=block');
    });
  });

  describe('Rate Limiting', () => {
    it('should include rate limit headers', async () => {
      const response = await request(app).get('/health');

      expect(response.headers['x-ratelimit-limit']).toBeDefined();
      expect(response.headers['x-ratelimit-remaining']).toBeDefined();
    });
  });

  describe('Correlation ID', () => {
    it('should return correlation ID in response', async () => {
      const response = await request(app).get('/health');

      expect(response.headers['x-correlation-id']).toBeDefined();
    });

    it('should use provided correlation ID', async () => {
      const correlationId = 'test-correlation-123';
      const response = await request(app)
        .get('/health')
        .set('X-Correlation-ID', correlationId);

      expect(response.headers['x-correlation-id']).toBe(correlationId);
    });
  });

  describe('Webhook Validation', () => {
    it('should reject requests without signature', async () => {
      const response = await request(app)
        .post('/webhooks/servicefusion')
        .send({ invalid: 'payload' });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid signature');
    });

    it('should reject invalid payload with valid signature', async () => {
      const payload = { invalid: 'payload' };
      const signature = signPayload(payload);

      const response = await request(app)
        .post('/webhooks/servicefusion')
        .set('x-servicefusion-signature', signature)
        .send(payload);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid payload');
    });

    it('should accept valid webhook payload with signature', async () => {
      const validPayload = {
        eventType: 'customer.created',
        eventId: 'evt-123',
        tenantId: '12345',
        timestamp: new Date().toISOString(),
        data: { customerId: 1 },
      };
      const signature = signPayload(validPayload);

      const response = await request(app)
        .post('/webhooks/servicefusion')
        .set('x-servicefusion-signature', signature)
        .send(validPayload);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.action).toBe('logged');
    });

    it('should process call.recording.ready events', async () => {
      const callPayload = {
        eventType: 'call.recording.ready',
        eventId: 'evt-456',
        tenantId: '12345',
        timestamp: new Date().toISOString(),
        data: {
          callId: 'call-123',
          recordingUrl: 'https://example.com/recording.mp3',
          callerPhone: '602-555-1234',
        },
      };
      const signature = signPayload(callPayload);

      const response = await request(app)
        .post('/webhooks/servicefusion')
        .set('x-servicefusion-signature', signature)
        .send(callPayload);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.action).toBe('schedule_job');
    });

    it('should reject invalid call recording data', async () => {
      const invalidCallPayload = {
        eventType: 'call.recording.ready',
        eventId: 'evt-789',
        tenantId: '12345',
        timestamp: new Date().toISOString(),
        data: {
          callId: '', // Empty - invalid
          recordingUrl: 'not-a-url', // Invalid URL
          callerPhone: '602-555-1234',
        },
      };
      const signature = signPayload(invalidCallPayload);

      const response = await request(app)
        .post('/webhooks/servicefusion')
        .set('x-servicefusion-signature', signature)
        .send(invalidCallPayload);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should reject invalid HMAC signature', async () => {
      const payload = {
        eventType: 'customer.created',
        eventId: 'evt-123',
        tenantId: '12345',
        timestamp: new Date().toISOString(),
        data: { customerId: 1 },
      };

      const response = await request(app)
        .post('/webhooks/servicefusion')
        .set('x-servicefusion-signature', 'invalid-signature')
        .send(payload);

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Invalid signature');
    });
  });

  describe('Request Body Limit', () => {
    it('should reject payloads larger than 1MB', async () => {
      const largePayload = {
        eventType: 'test',
        eventId: 'evt-large',
        tenantId: '12345',
        timestamp: new Date().toISOString(),
        data: { large: 'x'.repeat(2 * 1024 * 1024) }, // 2MB of data
      };

      const response = await request(app)
        .post('/webhooks/servicefusion')
        .send(largePayload);

      expect(response.status).toBe(413);
    });
  });
});

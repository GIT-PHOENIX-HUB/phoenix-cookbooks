import express, { Request, Response, Router, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { createLogger, withCorrelationIdAsync, getCorrelationId, type IncomingCall } from '@phoenix/shared';
import { getOrchestrator } from '../agents/orchestrator.js';

const logger = createLogger('webhooks');

// =============================================================================
// Webhook Signature Verification
// =============================================================================

const SIGNATURE_HEADER = 'x-servicefusion-signature';

// Validate webhook secret at module load time
function getWebhookSecret(): string {
  const secret = process.env.SERVICEFUSION_WEBHOOK_SECRET;
  if (!secret || secret.trim().length === 0) {
    const msg = 'CRITICAL: SERVICEFUSION_WEBHOOK_SECRET environment variable is not set or empty. Webhook verification will fail.';
    logger.error(msg);
    // In production, this should throw. In dev, we log but allow startup for testing.
    if (process.env.NODE_ENV === 'production') {
      throw new Error(msg);
    }
    return '';
  }
  return secret.trim();
}

const WEBHOOK_SECRET = getWebhookSecret();

function verifySignature(req: Request & { rawBody?: Buffer }): boolean {
  if (!WEBHOOK_SECRET) {
    logger.error('SERVICEFUSION_WEBHOOK_SECRET is not configured - rejecting request');
    return false;
  }

  const signatureHeader = req.headers[SIGNATURE_HEADER] as string | undefined;
  if (!signatureHeader) {
    logger.warn('Missing signature header on webhook request');
    return false;
  }

  if (!req.rawBody || req.rawBody.length === 0) {
    logger.warn('Missing raw body for signature verification');
    return false;
  }

  const expected = crypto.createHmac('sha256', WEBHOOK_SECRET).update(req.rawBody).digest('hex');
  const received = signatureHeader.trim();

  try {
    // Use timing safe comparison
    const expectedBuf = Buffer.from(expected, 'utf8');
    const receivedBuf = Buffer.from(received, 'utf8');
    if (expectedBuf.length !== receivedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, receivedBuf);
  } catch {
    return false;
  }
}

// =============================================================================
// Request Validation Schemas
// =============================================================================

const STWebhookPayloadSchema = z.object({
  eventType: z.string().min(1),
  eventId: z.string().min(1),
  tenantId: z.string().min(1),
  timestamp: z.string(),
  data: z.record(z.unknown()),
});

const CallRecordingDataSchema = z.object({
  callId: z.string().min(1),
  recordingUrl: z.string().url(),
  callerPhone: z.string().min(1),
});

// =============================================================================
// Rate Limiting
// =============================================================================

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 100; // 100 requests per minute per IP
const RATE_LIMIT_MAP_MAX_SIZE = 10000; // Prevent unbounded growth

function rateLimiter(req: Request, res: Response, next: NextFunction): void {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();

  // Prevent unbounded map growth
  if (rateLimitMap.size >= RATE_LIMIT_MAP_MAX_SIZE) {
    // Emergency cleanup - remove oldest entries
    const entriesToRemove = Math.floor(RATE_LIMIT_MAP_MAX_SIZE * 0.1);
    const iterator = rateLimitMap.keys();
    for (let i = 0; i < entriesToRemove; i++) {
      const key = iterator.next().value;
      if (key) rateLimitMap.delete(key);
    }
    logger.warn({ mapSize: rateLimitMap.size }, 'Rate limit map emergency cleanup triggered');
  }

  let entry = rateLimitMap.get(clientIp);

  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitMap.set(clientIp, entry);
  } else {
    entry.count++;
  }

  res.setHeader('X-RateLimit-Limit', RATE_LIMIT_MAX_REQUESTS);
  res.setHeader('X-RateLimit-Remaining', Math.max(0, RATE_LIMIT_MAX_REQUESTS - entry.count));
  res.setHeader('X-RateLimit-Reset', Math.ceil(entry.resetAt / 1000));

  if (entry.count > RATE_LIMIT_MAX_REQUESTS) {
    logger.warn({ clientIp, count: entry.count }, 'Rate limit exceeded');
    res.status(429).json({ error: 'Too many requests', retryAfter: Math.ceil((entry.resetAt - now) / 1000) });
    return;
  }

  next();
}

// Cleanup old entries periodically - track interval for cleanup
let cleanupInterval: ReturnType<typeof setInterval> | null = null;

function startRateLimitCleanup(): void {
  if (cleanupInterval) return;
  cleanupInterval = setInterval(() => {
    const now = Date.now();
    let removed = 0;
    for (const [key, entry] of rateLimitMap.entries()) {
      if (now > entry.resetAt) {
        rateLimitMap.delete(key);
        removed++;
      }
    }
    if (removed > 0) {
      logger.debug({ removed, remaining: rateLimitMap.size }, 'Rate limit cleanup completed');
    }
  }, RATE_LIMIT_WINDOW_MS);
}

function stopRateLimitCleanup(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
}

// Start cleanup on module load
startRateLimitCleanup();

// =============================================================================
// Correlation ID Middleware
// =============================================================================

function correlationMiddleware(req: Request, res: Response, next: NextFunction): void {
  const correlationId = (req.headers['x-correlation-id'] as string) || (req.headers['x-request-id'] as string);

  withCorrelationIdAsync(async () => {
    const currentId = getCorrelationId();
    res.setHeader('X-Correlation-ID', currentId || '');
    next();
  }, correlationId).catch(next);
}

// =============================================================================
// Health Check Types
// =============================================================================

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  uptime: number;
  correlationId?: string;
  checks: {
    servicefusion: { status: string; latency?: number };
    memory: { status: string; heapUsed: number; heapTotal: number };
    webhookSecret: { status: string };
  };
}

// =============================================================================
// Router
// =============================================================================

export function createWebhookRouter(): Router {
  const router = Router();
  const orchestrator = getOrchestrator();
  const startTime = Date.now();

  // Service Fusion webhook endpoint
  router.post('/servicefusion', async (req: Request, res: Response) => {
    const isValid = verifySignature(req as Request & { rawBody?: Buffer });
    if (!isValid) {
      logger.warn(
        { path: req.path, ip: req.ip || req.socket.remoteAddress },
        'Rejected webhook: invalid signature'
      );
      res.status(401).json({ success: false, error: 'Invalid signature' });
      return;
    }

    // Validate payload
    const parseResult = STWebhookPayloadSchema.safeParse(req.body);
    if (!parseResult.success) {
      logger.warn({ errors: parseResult.error.errors }, 'Invalid webhook payload');
      res.status(400).json({ success: false, error: 'Invalid payload', details: parseResult.error.errors });
      return;
    }

    const payload = parseResult.data;
    logger.info({ eventType: payload.eventType, eventId: payload.eventId, correlationId: getCorrelationId() }, 'Webhook received');

    try {
      if (payload.eventType === 'call.recording.ready') {
        // Validate call recording data
        const callDataResult = CallRecordingDataSchema.safeParse(payload.data);
        if (!callDataResult.success) {
          logger.warn({ errors: callDataResult.error.errors }, 'Invalid call recording data');
          res.status(400).json({ success: false, error: 'Invalid call recording data' });
          return;
        }

        const callData = callDataResult.data;
        const call: IncomingCall = {
          callId: callData.callId,
          callSid: callData.callId,
          recordingUrl: callData.recordingUrl,
          callerPhone: callData.callerPhone,
          callDirection: 'inbound',
          startTime: payload.timestamp,
          status: 'completed',
        };

        const decision = await orchestrator.processCompletedCall(call);
        logger.info({ eventId: payload.eventId, action: decision.action }, 'Call processed');
        res.json({ success: true, eventId: payload.eventId, action: decision.action, correlationId: getCorrelationId() });
      } else {
        res.json({ success: true, eventId: payload.eventId, action: 'logged', correlationId: getCorrelationId() });
      }
    } catch (error) {
      logger.error({ error, eventId: payload.eventId }, 'Webhook processing failed');
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Unknown', correlationId: getCorrelationId() });
    }
  });

  // Comprehensive health check
  router.get('/health', async (_req: Request, res: Response) => {
    const memoryUsage = process.memoryUsage();
    const heapUsedMB = Math.round(memoryUsage.heapUsed / 1024 / 1024);
    const heapTotalMB = Math.round(memoryUsage.heapTotal / 1024 / 1024);

    // Check Service Fusion connectivity
    let stStatus = { status: 'unknown', latency: 0 };
    try {
      const { getClient } = await import('@phoenix/servicefusion-mcp');
      const stClient = getClient();
      const start = Date.now();
      const healthy = await stClient.healthCheck();
      stStatus = { status: healthy ? 'healthy' : 'unhealthy', latency: Date.now() - start };
    } catch (e) {
      stStatus = { status: 'error', latency: 0 };
    }

    // Check webhook secret configuration
    const webhookSecretStatus = { status: WEBHOOK_SECRET ? 'configured' : 'missing' };

    // Determine overall health
    const isHealthy = stStatus.status === 'healthy' && WEBHOOK_SECRET;
    const isDegraded = stStatus.status !== 'healthy' || !WEBHOOK_SECRET;

    const health: HealthStatus = {
      status: isHealthy ? 'healthy' : (isDegraded ? 'degraded' : 'unhealthy'),
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      uptime: Math.floor((Date.now() - startTime) / 1000),
      correlationId: getCorrelationId(),
      checks: {
        servicefusion: stStatus,
        memory: {
          status: heapUsedMB < heapTotalMB * 0.9 ? 'healthy' : 'warning',
          heapUsed: heapUsedMB,
          heapTotal: heapTotalMB,
        },
        webhookSecret: webhookSecretStatus,
      },
    };

    res.status(health.status === 'healthy' ? 200 : 503).json(health);
  });

  return router;
}

export function createWebhookServer(port: number = 3000): express.Application {
  const app = express();

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });

  app.use(
    express.json({
      limit: '1mb',
      // Preserve raw body for signature verification
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(rateLimiter);
  app.use(correlationMiddleware);

  app.use('/webhooks', createWebhookRouter());

  // Simple liveness probe
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  // Readiness probe with full health check
  app.get('/ready', async (_req, res) => {
    try {
      const { getClient } = await import('@phoenix/servicefusion-mcp');
      const stClient = getClient();
      const healthy = await stClient.healthCheck();
      if (healthy) {
        res.json({ status: 'ready' });
      } else {
        res.status(503).json({ status: 'not ready', reason: 'Service Fusion unavailable' });
      }
    } catch (e) {
      res.status(503).json({ status: 'not ready', reason: 'Health check failed' });
    }
  });

  return app;
}

// Export cleanup function for graceful shutdown
export { stopRateLimitCleanup };

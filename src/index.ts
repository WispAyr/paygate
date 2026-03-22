import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { merchantRoutes } from './routes/merchants';
import { checkoutRoutes } from './routes/checkout';
import { webhookRoutes } from './routes/webhooks';
import { refundRoutes } from './routes/refunds';
import { paymentLinkRoutes } from './routes/payment-links';
import { reportingRoutes } from './routes/reporting';
import { startWebhookWorker } from './queue/webhook-forwarder';
import path from 'path';

const PORT = parseInt(process.env.PORT || '3885');
const HOST = process.env.HOST || '0.0.0.0';

async function main() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
      transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty' } : undefined,
    },
    bodyLimit: 1048576, // 1MB for webhooks
  });

  // Need raw body for Stripe webhook verification
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
    try {
      (req as any).rawBody = body;
      const json = JSON.parse(body.toString());
      done(null, json);
    } catch (err: any) {
      done(err, undefined);
    }
  });

  await app.register(cors, { origin: true });

  // Serve dashboard static files
  const dashboardPath = path.join(__dirname, '..', 'dashboard', 'dist');
  try {
    await app.register(fastifyStatic, {
      root: dashboardPath,
      prefix: '/dashboard/',
      decorateReply: false,
    });
  } catch {
    console.log('Dashboard not built yet — skipping static serving');
  }

  // Register routes
  await app.register(merchantRoutes);
  await app.register(checkoutRoutes);
  await app.register(webhookRoutes);
  await app.register(refundRoutes);
  await app.register(paymentLinkRoutes);
  await app.register(reportingRoutes);

  // Root
  app.get('/', async () => ({
    service: 'PayGate',
    version: '1.0.0',
    description: 'Shared Stripe Connect payment service',
    docs: '/api/health',
    dashboard: '/dashboard/',
  }));

  // Start webhook forwarder
  try {
    startWebhookWorker();
    console.log('🔄 Webhook forwarder worker started');
  } catch (err) {
    console.warn('⚠️ Could not start webhook worker (Redis not available?):', err);
  }

  await app.listen({ port: PORT, host: HOST });
  console.log(`💳 PayGate running on http://${HOST}:${PORT}`);
}

main().catch(err => {
  console.error('Failed to start PayGate:', err);
  process.exit(1);
});

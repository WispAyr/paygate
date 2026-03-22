import { FastifyInstance } from 'fastify';
import { query } from '../db/connection';
import { nanoid } from 'nanoid';
import { constructWebhookEvent } from '../services/stripe';
import { webhookQueue } from '../queue/webhook-forwarder';

export async function webhookRoutes(app: FastifyInstance) {
  // Stripe webhook — no auth, raw body needed
  app.post('/api/webhooks/stripe', {
    config: { rawBody: true },
  }, async (request, reply) => {
    const signature = request.headers['stripe-signature'] as string;
    if (!signature) return reply.code(400).send({ error: 'Missing stripe-signature' });

    let event;
    try {
      event = constructWebhookEvent(request.rawBody as Buffer, signature);
    } catch (err: any) {
      console.error('Webhook signature verification failed:', err.message);
      return reply.code(400).send({ error: 'Invalid signature' });
    }

    // Idempotency check
    const existing = await query('SELECT id FROM webhook_events WHERE stripe_event_id = $1', [event.id]);
    if (existing.rows.length > 0) {
      return { received: true, duplicate: true };
    }

    const eventId = 'evt_' + nanoid(16);
    await query(
      'INSERT INTO webhook_events (id, stripe_event_id, event_type, payload) VALUES ($1, $2, $3, $4)',
      [eventId, event.id, event.type, JSON.stringify(event.data)]
    );

    try {
      await processWebhookEvent(event);
      await query('UPDATE webhook_events SET processed = true WHERE id = $1', [eventId]);
    } catch (err: any) {
      await query('UPDATE webhook_events SET error = $1 WHERE id = $2', [err.message, eventId]);
      console.error('Webhook processing error:', err);
    }

    return { received: true };
  });
}

async function processWebhookEvent(event: any) {
  const metadata = event.data?.object?.metadata || {};
  const tenantId = metadata.tenant_id;
  const txId = metadata.paygate_tx_id;

  switch (event.type) {
    case 'checkout.session.completed': {
      if (txId) {
        const pi = event.data.object.payment_intent;
        await query(
          'UPDATE transactions SET status = $1, stripe_payment_intent_id = $2, updated_at = NOW() WHERE id = $3',
          ['succeeded', pi, txId]
        );
      }
      break;
    }
    case 'payment_intent.succeeded': {
      if (txId) {
        await query("UPDATE transactions SET status = 'succeeded', updated_at = NOW() WHERE id = $1", [txId]);
      }
      break;
    }
    case 'payment_intent.payment_failed': {
      if (txId) {
        await query("UPDATE transactions SET status = 'failed', updated_at = NOW() WHERE id = $1", [txId]);
      }
      break;
    }
    case 'account.updated': {
      const accountId = event.data.object.id;
      const chargesEnabled = event.data.object.charges_enabled;
      const payoutsEnabled = event.data.object.payouts_enabled;
      const status = chargesEnabled && payoutsEnabled ? 'active' : 
                     event.data.object.requirements?.disabled_reason ? 'restricted' : 'onboarding';
      await query(
        'UPDATE merchants SET status = $1, onboarding_complete = $2, updated_at = NOW() WHERE stripe_account_id = $3',
        [status, chargesEnabled && payoutsEnabled, accountId]
      );
      break;
    }
    case 'charge.refund.created': {
      // handled by refund endpoint tracking
      break;
    }
  }

  // Forward to tenant's callback URL
  if (tenantId) {
    const tenantResult = await query('SELECT * FROM tenants WHERE id = $1', [tenantId]);
    if (tenantResult.rows.length > 0 && tenantResult.rows[0].webhook_callback_url) {
      await webhookQueue.add('forward', {
        callbackUrl: tenantResult.rows[0].webhook_callback_url,
        event: {
          type: event.type,
          data: event.data.object,
          tenantId,
          merchantId: metadata.merchant_id,
          timestamp: new Date().toISOString(),
        },
      }, {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
      });
    }
  }
}

import { FastifyInstance } from 'fastify';
import { query } from '../db/connection';
import { nanoid } from 'nanoid';
import { authenticateTenant } from '../middleware/auth';
import * as stripeService from '../services/stripe';
import { CreateCheckoutBody } from '../types';

export async function checkoutRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticateTenant);

  app.post<{ Body: CreateCheckoutBody }>('/api/checkout', async (request, reply) => {
    const tenant = request.tenant!;
    const { merchantId, lineItems, platformFee, successUrl, cancelUrl, metadata, mode } = request.body;

    // Look up merchant
    const merchantResult = await query('SELECT * FROM merchants WHERE id = $1 AND tenant_id = $2', [merchantId, tenant.id]);
    if (!merchantResult.rows.length) return reply.code(404).send({ error: 'Merchant not found' });

    const merchant = merchantResult.rows[0];
    if (!merchant.stripe_account_id) return reply.code(400).send({ error: 'Merchant has no Stripe account' });

    // Calculate platform fee
    const totalAmount = lineItems.reduce((sum, item) => sum + (item.amount * item.quantity), 0);
    const fee = platformFee ?? Math.round(totalAmount * (tenant.platform_fee_percent / 100)) + (tenant.platform_fee_fixed || 0);

    const txId = 'tx_' + nanoid(16);

    try {
      const session = await stripeService.createCheckoutSession({
        lineItems,
        connectedAccountId: merchant.stripe_account_id,
        applicationFee: fee,
        successUrl,
        cancelUrl,
        metadata: { ...metadata, paygate_tx_id: txId, tenant_id: tenant.id },
        mode,
      });

      await query(
        `INSERT INTO transactions (id, tenant_id, merchant_id, stripe_checkout_session_id, amount, platform_fee, status, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, 'processing', $7)`,
        [txId, tenant.id, merchantId, session.id, totalAmount, fee, JSON.stringify(metadata || {})]
      );

      return { transactionId: txId, checkoutUrl: session.url, sessionId: session.id };
    } catch (err: any) {
      return reply.code(500).send({ error: 'Failed to create checkout session', details: err.message });
    }
  });
}

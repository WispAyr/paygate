import { FastifyInstance } from 'fastify';
import { query } from '../db/connection';
import { nanoid } from 'nanoid';
import { authenticateTenant } from '../middleware/auth';
import * as stripeService from '../services/stripe';
import { CreatePaymentLinkBody } from '../types';

export async function paymentLinkRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticateTenant);

  app.post<{ Body: CreatePaymentLinkBody }>('/api/payment-links', async (request, reply) => {
    const tenant = request.tenant!;
    const { merchantId, name, amount, currency = 'gbp', metadata } = request.body;

    const merchantResult = await query('SELECT * FROM merchants WHERE id = $1 AND tenant_id = $2', [merchantId, tenant.id]);
    if (!merchantResult.rows.length) return reply.code(404).send({ error: 'Merchant not found' });

    const merchant = merchantResult.rows[0];
    if (!merchant.stripe_account_id) return reply.code(400).send({ error: 'Merchant has no Stripe account' });

    const fee = Math.round(amount * (tenant.platform_fee_percent / 100)) + (tenant.platform_fee_fixed || 0);

    try {
      const { priceId, paymentLink } = await stripeService.createPaymentLink({
        connectedAccountId: merchant.stripe_account_id,
        name,
        amount,
        currency,
        applicationFee: fee,
      });

      const linkId = 'plink_' + nanoid(16);
      await query(
        `INSERT INTO payment_links (id, tenant_id, merchant_id, stripe_payment_link_id, stripe_price_id, name, amount, currency, url, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [linkId, tenant.id, merchantId, paymentLink.id, priceId, name, amount, currency, paymentLink.url, JSON.stringify(metadata || {})]
      );

      return { id: linkId, url: paymentLink.url, amount, currency };
    } catch (err: any) {
      return reply.code(500).send({ error: 'Failed to create payment link', details: err.message });
    }
  });
}

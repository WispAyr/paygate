import { FastifyInstance } from 'fastify';
import { query } from '../db/connection';
import { nanoid } from 'nanoid';
import { authenticateTenant } from '../middleware/auth';
import * as stripe from '../services/stripe';
import { CreateMerchantBody } from '../types';

export async function merchantRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticateTenant);

  // Create merchant + connected account
  app.post<{ Body: CreateMerchantBody }>('/api/merchants', async (request, reply) => {
    const tenant = request.tenant!;
    const { name, email, metadata } = request.body;
    const id = 'merch_' + nanoid(16);

    let stripeAccountId: string | null = null;
    let onboardingUrl: string | null = null;

    try {
      const account = await stripe.createConnectedAccount(email, name);
      stripeAccountId = account.id;

      const baseUrl = `${request.protocol}://${request.hostname}`;
      onboardingUrl = await stripe.createOnboardingLink(
        account.id,
        `${baseUrl}/api/merchants/${id}/onboarding-link`,
        `${baseUrl}/api/merchants/${id}/onboarding-complete`
      );
    } catch (err: any) {
      // Stripe not configured — still create merchant record
      console.warn('Stripe not available, creating merchant without connected account:', err.message);
    }

    await query(
      `INSERT INTO merchants (id, tenant_id, stripe_account_id, name, email, status, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, tenant.id, stripeAccountId, name, email, stripeAccountId ? 'onboarding' : 'pending', JSON.stringify(metadata || {})]
    );

    return { id, stripeAccountId, onboardingUrl, status: stripeAccountId ? 'onboarding' : 'pending' };
  });

  // List merchants
  app.get('/api/merchants', async (request) => {
    const tenant = request.tenant!;
    const isAdmin = tenant.id === '_admin';
    const result = isAdmin
      ? await query('SELECT * FROM merchants ORDER BY created_at DESC')
      : await query('SELECT * FROM merchants WHERE tenant_id = $1 ORDER BY created_at DESC', [tenant.id]);
    return result.rows;
  });

  // Get merchant details
  app.get<{ Params: { id: string } }>('/api/merchants/:id', async (request, reply) => {
    const { id } = request.params;
    const result = await query('SELECT * FROM merchants WHERE id = $1', [id]);
    if (!result.rows.length) return reply.code(404).send({ error: 'Merchant not found' });

    const merchant = result.rows[0];
    let balance = null;
    if (merchant.stripe_account_id) {
      try { balance = await stripe.getAccountBalance(merchant.stripe_account_id); } catch {}
    }
    return { ...merchant, balance };
  });

  // Refresh onboarding link
  app.get<{ Params: { id: string } }>('/api/merchants/:id/onboarding-link', async (request, reply) => {
    const { id } = request.params;
    const result = await query('SELECT * FROM merchants WHERE id = $1', [id]);
    if (!result.rows.length) return reply.code(404).send({ error: 'Merchant not found' });

    const merchant = result.rows[0];
    if (!merchant.stripe_account_id) return reply.code(400).send({ error: 'No Stripe account linked' });

    const baseUrl = `${request.protocol}://${request.hostname}`;
    const url = await stripe.createOnboardingLink(
      merchant.stripe_account_id,
      `${baseUrl}/api/merchants/${id}/onboarding-link`,
      `${baseUrl}/api/merchants/${id}/onboarding-complete`
    );
    return { url };
  });
}

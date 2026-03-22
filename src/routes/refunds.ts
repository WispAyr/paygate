import { FastifyInstance } from 'fastify';
import { query } from '../db/connection';
import { nanoid } from 'nanoid';
import { authenticateTenant } from '../middleware/auth';
import * as stripeService from '../services/stripe';
import { CreateRefundBody } from '../types';

export async function refundRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticateTenant);

  app.post<{ Body: CreateRefundBody }>('/api/refunds', async (request, reply) => {
    const { paymentId, amount, reason } = request.body;

    // Find the transaction
    const txResult = await query(
      'SELECT * FROM transactions WHERE stripe_payment_intent_id = $1 OR id = $2',
      [paymentId, paymentId]
    );
    if (!txResult.rows.length) return reply.code(404).send({ error: 'Transaction not found' });

    const tx = txResult.rows[0];
    if (!tx.stripe_payment_intent_id) return reply.code(400).send({ error: 'No payment intent to refund' });

    try {
      const refund = await stripeService.createRefund(tx.stripe_payment_intent_id, amount);
      const refundId = 'ref_' + nanoid(16);

      await query(
        'INSERT INTO refunds (id, transaction_id, stripe_refund_id, amount, reason, status) VALUES ($1, $2, $3, $4, $5, $6)',
        [refundId, tx.id, refund.id, amount || tx.amount, reason || null, 'succeeded']
      );

      const newStatus = (amount && amount < tx.amount) ? 'partially_refunded' : 'refunded';
      await query('UPDATE transactions SET status = $1, updated_at = NOW() WHERE id = $2', [newStatus, tx.id]);

      return { refundId, stripeRefundId: refund.id, amount: amount || tx.amount, status: 'succeeded' };
    } catch (err: any) {
      return reply.code(500).send({ error: 'Refund failed', details: err.message });
    }
  });
}

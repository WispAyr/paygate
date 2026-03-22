import { FastifyInstance } from 'fastify';
import { query } from '../db/connection';
import { authenticateTenant } from '../middleware/auth';

export async function reportingRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticateTenant);

  // List transactions
  app.get('/api/transactions', async (request) => {
    const tenant = request.tenant!;
    const { status, merchantId, limit = '50', offset = '0' } = request.query as any;
    const isAdmin = tenant.id === '_admin';

    let sql = 'SELECT * FROM transactions WHERE 1=1';
    const params: any[] = [];
    let idx = 1;

    if (!isAdmin) { sql += ` AND tenant_id = $${idx++}`; params.push(tenant.id); }
    if (status) { sql += ` AND status = $${idx++}`; params.push(status); }
    if (merchantId) { sql += ` AND merchant_id = $${idx++}`; params.push(merchantId); }

    sql += ` ORDER BY created_at DESC LIMIT $${idx++} OFFSET $${idx++}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await query(sql, params);
    return result.rows;
  });

  // Stats
  app.get('/api/stats', async (request) => {
    const tenant = request.tenant!;
    const isAdmin = tenant.id === '_admin';
    const filter = isAdmin ? '' : 'WHERE tenant_id = $1';
    const params = isAdmin ? [] : [tenant.id];

    const [totals, merchantCount] = await Promise.all([
      query(`SELECT 
        COUNT(*) as total_transactions,
        COALESCE(SUM(CASE WHEN status = 'succeeded' THEN amount ELSE 0 END), 0) as total_revenue,
        COALESCE(SUM(CASE WHEN status = 'succeeded' THEN platform_fee ELSE 0 END), 0) as total_fees,
        COUNT(CASE WHEN status = 'succeeded' THEN 1 END) as successful,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed,
        COUNT(CASE WHEN status IN ('refunded','partially_refunded') THEN 1 END) as refunded
      FROM transactions ${filter}`, params),
      query(`SELECT COUNT(*) as count, 
        COUNT(CASE WHEN status = 'active' THEN 1 END) as active
      FROM merchants ${filter.replace('tenant_id', 'tenant_id')}`, params),
    ]);

    return {
      transactions: totals.rows[0],
      merchants: merchantCount.rows[0],
    };
  });

  // Payouts per merchant
  app.get('/api/payouts', async (request) => {
    const tenant = request.tenant!;
    const isAdmin = tenant.id === '_admin';
    const filter = isAdmin ? '' : 'WHERE m.tenant_id = $1';
    const params = isAdmin ? [] : [tenant.id];

    const result = await query(`
      SELECT m.id, m.name, m.status, m.stripe_account_id,
        COUNT(t.id) as transaction_count,
        COALESCE(SUM(CASE WHEN t.status = 'succeeded' THEN t.amount - t.platform_fee ELSE 0 END), 0) as total_earned,
        COALESCE(SUM(CASE WHEN t.status = 'succeeded' THEN t.platform_fee ELSE 0 END), 0) as total_fees_paid
      FROM merchants m
      LEFT JOIN transactions t ON t.merchant_id = m.id
      ${filter}
      GROUP BY m.id, m.name, m.status, m.stripe_account_id
      ORDER BY total_earned DESC
    `, params);

    return result.rows;
  });

  // Health check
  app.get('/api/health', { config: { skipAuth: true } }, async () => {
    return { status: 'ok', service: 'paygate', timestamp: new Date().toISOString() };
  });

  // Tenants (admin only)
  app.get('/api/tenants', async (request, reply) => {
    if (request.tenant?.id !== '_admin') return reply.code(403).send({ error: 'Admin only' });
    const result = await query('SELECT id, name, platform_fee_percent, platform_fee_fixed, webhook_callback_url, active, created_at FROM tenants ORDER BY created_at');
    return result.rows;
  });
}

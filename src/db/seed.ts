import 'dotenv/config';
import { pool, query } from './connection';
import { nanoid } from 'nanoid';

async function seed() {
  // Tenants
  await query(`
    INSERT INTO tenants (id, name, api_key, platform_fee_percent, webhook_callback_url)
    VALUES 
      ('tenant_pitchup', 'PitchUp', 'pk_pitchup_' || $1, 15.00, 'https://pitchup.local-connect.uk/api/webhooks/payment'),
      ('tenant_pavilion', 'Pavilion Tickets', 'pk_pavilion_' || $2, 5.00, 'https://tickets.ayrpavilion.com/api/webhooks/payment')
    ON CONFLICT (id) DO NOTHING
  `, [nanoid(24), nanoid(24)]);

  // Demo merchants for PitchUp
  const merchants = [
    { id: 'merch_dannys', name: "Danny's Chippy", email: 'danny@example.com' },
    { id: 'merch_pizza', name: 'Pizza Nomad', email: 'pizza@example.com' },
    { id: 'merch_coffee', name: 'The Coffee Van', email: 'coffee@example.com' },
  ];

  for (const m of merchants) {
    await query(`
      INSERT INTO merchants (id, tenant_id, name, email, status)
      VALUES ($1, 'tenant_pitchup', $2, $3, 'pending')
      ON CONFLICT (id) DO NOTHING
    `, [m.id, m.name, m.email]);
  }

  console.log('✅ Seed data inserted');
  await pool.end();
}

seed().catch(err => { console.error('Seed failed:', err); process.exit(1); });

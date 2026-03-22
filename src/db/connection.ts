import { Pool } from 'pg';

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://paygate:paygate_secret@localhost:5432/paygate',
  max: 20,
});

export async function query(text: string, params?: any[]) {
  return pool.query(text, params);
}

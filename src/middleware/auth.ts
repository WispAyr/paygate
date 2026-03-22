import { FastifyRequest, FastifyReply } from 'fastify';
import { query } from '../db/connection';
import { Tenant } from '../types';

declare module 'fastify' {
  interface FastifyRequest {
    tenant?: Tenant;
    rawBody?: Buffer;
  }
}

export async function authenticateTenant(request: FastifyRequest, reply: FastifyReply) {
  const apiKey = request.headers['x-api-key'] as string;
  if (!apiKey) {
    return reply.code(401).send({ error: 'Missing API key' });
  }

  // Admin key bypasses tenant scoping
  if (apiKey === process.env.ADMIN_API_KEY) {
    (request as any).tenant = { id: '_admin', name: 'Admin', api_key: apiKey } as Tenant;
    return;
  }

  const result = await query('SELECT * FROM tenants WHERE api_key = $1 AND active = true', [apiKey]);
  if (result.rows.length === 0) {
    return reply.code(401).send({ error: 'Invalid API key' });
  }

  (request as any).tenant = result.rows[0] as Tenant;
}

export async function authenticateAdmin(request: FastifyRequest, reply: FastifyReply) {
  const apiKey = request.headers['x-api-key'] as string;
  if (apiKey !== process.env.ADMIN_API_KEY) {
    return reply.code(403).send({ error: 'Admin access required' });
  }
}

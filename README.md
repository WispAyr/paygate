# PayGate — Shared Stripe Connect Payment Service

Centralised payment processing for the Local Connect SaaS ecosystem. Handles Stripe Connect marketplace payments with configurable platform fees, merchant onboarding, webhook forwarding, and an admin dashboard.

## Quick Start

```bash
# Install deps
npm install
cd dashboard && npm install && cd ..

# Set up environment
cp .env.example .env  # Edit with your Stripe keys

# Database
npm run db:migrate
npm run db:seed

# Run
npm run dev           # Development
npm run build && npm start  # Production

# Dashboard
cd dashboard && npm run build  # Builds to dashboard/dist, served by API
```

## API

All endpoints require `x-api-key` header (tenant API key or admin key).

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/merchants | Create merchant + Stripe Connect account |
| GET | /api/merchants | List merchants |
| GET | /api/merchants/:id | Merchant details + balance |
| GET | /api/merchants/:id/onboarding-link | Refresh onboarding URL |
| POST | /api/checkout | Create Stripe Checkout session |
| POST | /api/payment-links | Create shareable payment link |
| POST | /api/refunds | Process refund |
| POST | /api/webhooks/stripe | Stripe webhook endpoint (no auth) |
| GET | /api/transactions | List transactions |
| GET | /api/stats | Revenue & fee stats |
| GET | /api/payouts | Payout history per merchant |
| GET | /api/tenants | List tenants (admin only) |
| GET | /api/health | Health check |

## Architecture

- **Fastify** REST API with TypeScript
- **PostgreSQL** for merchants, transactions, webhook events
- **BullMQ** + Redis for reliable webhook forwarding to tenant callback URLs
- **Stripe Connect Express** for merchant onboarding (hosted, minimal friction)
- **Destination charges** model — platform creates charge, splits funds

## Environment Variables

| Variable | Description |
|----------|-------------|
| PORT | Server port (default: 3885) |
| DATABASE_URL | PostgreSQL connection string |
| REDIS_URL | Redis connection string |
| STRIPE_SECRET_KEY | Stripe API secret key |
| STRIPE_WEBHOOK_SECRET | Stripe webhook signing secret |
| STRIPE_CONNECT_CLIENT_ID | Stripe Connect client ID |
| ADMIN_API_KEY | Admin dashboard API key |

## Port: 3885

import Stripe from 'stripe';

let stripeInstance: Stripe | null = null;

export function getStripe(): Stripe {
  if (!stripeInstance) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error('STRIPE_SECRET_KEY not configured');
    stripeInstance = new Stripe(key, { apiVersion: '2025-02-24.acacia' as any });
  }
  return stripeInstance;
}

export async function createConnectedAccount(email: string, businessName: string): Promise<Stripe.Account> {
  const stripe = getStripe();
  return stripe.accounts.create({
    type: 'express',
    email,
    business_profile: { name: businessName },
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
  });
}

export async function createOnboardingLink(accountId: string, refreshUrl: string, returnUrl: string): Promise<string> {
  const stripe = getStripe();
  const link = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: 'account_onboarding',
  });
  return link.url;
}

export async function createCheckoutSession(params: {
  lineItems: { name: string; amount: number; quantity: number }[];
  connectedAccountId: string;
  applicationFee: number;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, any>;
  mode?: 'payment' | 'subscription';
}): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe();
  return stripe.checkout.sessions.create({
    mode: params.mode || 'payment',
    line_items: params.lineItems.map(item => ({
      price_data: {
        currency: 'gbp',
        product_data: { name: item.name },
        unit_amount: item.amount,
      },
      quantity: item.quantity,
    })),
    payment_intent_data: {
      application_fee_amount: params.applicationFee,
      transfer_data: {
        destination: params.connectedAccountId,
      },
    },
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    metadata: params.metadata || {},
  });
}

export async function createRefund(paymentIntentId: string, amount?: number): Promise<Stripe.Refund> {
  const stripe = getStripe();
  return stripe.refunds.create({
    payment_intent: paymentIntentId,
    ...(amount ? { amount } : {}),
  });
}

export async function getAccountBalance(accountId: string): Promise<Stripe.Balance> {
  const stripe = getStripe();
  return stripe.balance.retrieve({ stripeAccount: accountId });
}

export async function getAccount(accountId: string): Promise<Stripe.Account> {
  const stripe = getStripe();
  return stripe.accounts.retrieve(accountId);
}

export async function createPaymentLink(params: {
  connectedAccountId: string;
  name: string;
  amount: number;
  currency: string;
  applicationFee: number;
}): Promise<{ priceId: string; paymentLink: Stripe.PaymentLink }> {
  const stripe = getStripe();
  const product = await stripe.products.create({ name: params.name });
  const price = await stripe.prices.create({
    product: product.id,
    unit_amount: params.amount,
    currency: params.currency,
  });
  const paymentLink = await stripe.paymentLinks.create({
    line_items: [{ price: price.id, quantity: 1 }],
    application_fee_amount: params.applicationFee,
    transfer_data: { destination: params.connectedAccountId },
  });
  return { priceId: price.id, paymentLink };
}

export function constructWebhookEvent(payload: Buffer, signature: string): Stripe.Event {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET not configured');
  return stripe.webhooks.constructEvent(payload, signature, secret);
}

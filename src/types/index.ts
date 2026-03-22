export interface Tenant {
  id: string;
  name: string;
  api_key: string;
  platform_fee_percent: number;
  platform_fee_fixed: number;
  webhook_callback_url: string | null;
  stripe_secret_key: string | null;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface Merchant {
  id: string;
  tenant_id: string;
  stripe_account_id: string | null;
  name: string;
  email: string | null;
  status: 'pending' | 'onboarding' | 'active' | 'restricted' | 'disabled';
  onboarding_complete: boolean;
  metadata: Record<string, any>;
  created_at: Date;
  updated_at: Date;
}

export interface Transaction {
  id: string;
  tenant_id: string;
  merchant_id: string;
  stripe_payment_intent_id: string | null;
  stripe_checkout_session_id: string | null;
  amount: number;
  currency: string;
  platform_fee: number;
  status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'refunded' | 'partially_refunded';
  metadata: Record<string, any>;
  created_at: Date;
  updated_at: Date;
}

export interface CreateMerchantBody {
  name: string;
  email: string;
  metadata?: Record<string, any>;
}

export interface CreateCheckoutBody {
  merchantId: string;
  lineItems: { name: string; amount: number; quantity: number }[];
  platformFee?: number;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, any>;
  mode?: 'payment' | 'subscription';
}

export interface CreateRefundBody {
  paymentId: string;
  amount?: number;
  reason?: string;
}

export interface CreatePaymentLinkBody {
  merchantId: string;
  name: string;
  amount: number;
  currency?: string;
  metadata?: Record<string, any>;
}

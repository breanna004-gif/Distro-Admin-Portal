export type PaymentStatus = 'PENDING' | 'PAID' | 'SUCCESS' | 'FAILED' | 'REVERSED' | 'REFUNDED' | 'CANCELLED' | 'PROCESSING' | 'UNKNOWN';
export type ProviderMode = 'TEST' | 'LIVE' | 'DEMO';
export type TransactionType = 'CUSTOMER_ORDER' | 'MARKETPLACE_CHECKOUT';

export interface Payment {
  id: string;
  orderId: string;
  customerName: string;
  organizationName?: string;
  amount: number;
  currency: string;
  method: 'MPESA' | 'CARD' | 'BANK_TRANSFER' | 'CASH' | 'OTHER';
  status: PaymentStatus;
  transactionReference?: string;
  paymentDate?: string;
  createdAt?: string;
  updatedAt?: string;
  failureReason?: string;
  provider?: 'PAYSTACK' | 'DARAJA' | 'DEMO';
  providerMode?: ProviderMode;
  transactionType?: TransactionType;
  demo?: boolean;
  initiatingUser?: string;
  organizationId?: string;
  context?: string;
  allocationTotals?: { gross?: number; providerFee?: number; platformCommission?: number; organizationPayable?: number };
  settlementStates?: string[];
  refundAmount?: number;
  refundStates?: string[];
  disputeCount?: number;
}


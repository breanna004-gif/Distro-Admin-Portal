export type SettlementStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'ON_HOLD';

export type BatchStatus = 'CREATED' | 'APPROVED' | 'EXECUTED' | 'FAILED';

export type DisputeStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'REJECTED';

export type RefundStatus = 'PENDING' | 'PROCESSED' | 'FAILED';

export type ReconciliationStatus = 'BALANCED' | 'DISCREPANCY' | 'UNMATCHED';

export type BeneficiaryStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';

export type WebhookStatus = 'RECEIVED' | 'PROCESSED' | 'FAILED';

export interface Settlement {
  id: string;
  organizationId?: string;
  organizationName?: string;
  beneficiaryId?: string;
  amount: number;
  currency: string;
  status: SettlementStatus;
  destination?: string;
  paymentReference?: string;
  failureReason?: string;
  retryCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SettlementBatch {
  id: string;
  batchNumber?: string;
  status: BatchStatus;
  settlementCount?: number;
  totalAmount?: number;
  currency?: string;
  createdAt?: string;
  approvedAt?: string;
  executedAt?: string;
}

export interface JournalLine {
  accountType?: string;
  direction?: string;
  amount?: number | string;
  description?: string;
  organizationId?: string | null;
}

export interface JournalEntry {
  id: string;
  entryNumber?: string;
  transactionReference?: string;
  entryType?: string;
  sourceType?: string;
  eventType?: string;
  amount: number;
  currency: string;
  debitAccount?: string;
  creditAccount?: string;
  description?: string;
  status?: string;
  createdAt?: string;
  entries?: JournalLine[];
}

export interface Dispute {
  id: string;
  paymentId?: string;
  amount: number;
  currency: string;
  reason?: string;
  status: DisputeStatus;
  claimant?: string;
  reviewNote?: string;
  clearForSettlement?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Refund {
  id: string;
  paymentId: string;
  amount: number;
  currency: string;
  reason?: string;
  status: RefundStatus;
  createdAt?: string;
}

export interface ReconciliationRecord {
  id: string;
  date?: string;
  provider?: string;
  providerMode?: string;
  providerTotal?: number;
  internalTotal?: number;
  difference?: number;
  status?: ReconciliationStatus;
  currency?: string;
  notes?: string;
}

export interface CommissionRule {
  id: string;
  name: string;
  ruleType?: string;
  percentage?: number;
  fixedAmount?: number;
  currency?: string;
  organizationType?: string;
  active: boolean;
  createdAt?: string;
}

export interface Beneficiary {
  id: string;
  organizationId?: string;
  organizationName?: string;
  accountType?: 'BANK' | 'MPESA';
  accountNumber?: string;
  accountName?: string;
  bankName?: string;
  bankCode?: string;
  status: BeneficiaryStatus;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt?: string;
}

export interface WebhookEvent {
  id: string;
  provider?: string;
  eventType?: string;
  eventReference?: string;
  status: WebhookStatus;
  errorMessage?: string;
  retryCount?: number;
  receivedAt?: string;
  lastAttemptAt?: string;
}

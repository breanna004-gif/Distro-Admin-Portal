import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  Beneficiary,
  CommissionRule,
  Dispute,
  JournalEntry,
  ReconciliationRecord,
  Refund,
  Settlement,
  SettlementBatch,
  WebhookEvent
} from '../models/financial.model';

export interface SpringPage<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PageQuery {
  page?: number;
  size?: number;
  status?: string;
  from?: string;
  to?: string;
  search?: string;
}

export interface OrganizationBalance {
  organizationId: string;
  amount: number;
}

export interface CustomerOrderReconciliationSummary {
  enabled: boolean;
  feeRatePercent: number;
  platformFeesOnPendingOrders: number;
  pendingByOrganization: Record<string, number>;
  clearedByOrganization: Record<string, number>;
  clearedPlatformDelivery: number;
  failedOrderIds: string[];
  heldOrderIds: string[];
  platformFeeIncome?: number;
  deliveryIncome?: number;
}

@Injectable({ providedIn: 'root' })
export class FinancialOperationsService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/admin/financial';

  private params(query: PageQuery = {}): HttpParams {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });
    return params;
  }

  getPlatformWallet(): Observable<{
    collected: number;
    distributorPayable: number;
    manufacturerPayable: number;
    platformRevenue: number;
    heldForDelivery: number;
    currency: string;
  }> {
    return this.http.get<{
      collected?: number | string;
      distributorPayable?: number | string;
      manufacturerPayable?: number | string;
      platformRevenue?: number | string;
      heldForDelivery?: number | string;
      currency?: string;
    }>(`${this.base}/wallet`).pipe(
      map(row => ({
        collected: Number(row.collected ?? 0),
        distributorPayable: Number(row.distributorPayable ?? 0),
        manufacturerPayable: Number(row.manufacturerPayable ?? 0),
        platformRevenue: Number(row.platformRevenue ?? 0),
        heldForDelivery: Number(row.heldForDelivery ?? 0),
        currency: row.currency || 'KES'
      }))
    );
  }

  getCustomerWallet(): Observable<{ collected: number; platformFee: number; distributorPayable: number; currency: string }> {
    return this.http.get<{
      collected?: number | string;
      platformFee?: number | string;
      distributorPayable?: number | string;
      currency?: string;
    }>(`${this.base}/customer-wallet`).pipe(
      map(row => ({
        collected: Number(row.collected ?? 0),
        platformFee: Number(row.platformFee ?? 0),
        distributorPayable: Number(row.distributorPayable ?? 0),
        currency: row.currency || 'KES'
      }))
    );
  }

  getJournals<T = JournalEntry>(query: PageQuery = {}): Observable<SpringPage<T>> {
    return this.http.get<SpringPage<T>>(`${this.base}/ledger/journals`, { params: this.params(query) });
  }

  getOrderAmounts(): Observable<Array<{ subtotal: number; delivery: number; total: number; status: string }>> {
    const params = new HttpParams().set('page', '0').set('size', '100');
    return this.http.get<SpringPage<{
      subtotalAmount?: number | string;
      deliveryFee?: number | string;
      totalAmount?: number | string;
      status?: string;
    }>>('/api/v1/orders', { params }).pipe(
      map(page => (page.content || []).map(order => ({
        subtotal: Number(order.subtotalAmount ?? order.totalAmount ?? 0),
        delivery: Number(order.deliveryFee ?? 0),
        total: Number(order.totalAmount ?? 0),
        status: order.status || ''
      })))
    );
  }

  getJournal<T = JournalEntry>(id: string): Observable<T> {
    return this.http.get<T>(`${this.base}/ledger/journals/${encodeURIComponent(id)}`);
  }

  getCommissionRules<T = CommissionRule>(): Observable<T[]> {
    return this.http.get<T[]>(`${this.base}/commission-rules`);
  }

  createCommissionRule<T = CommissionRule>(request: unknown): Observable<T> {
    return this.http.post<T>(`${this.base}/commission-rules`, request);
  }

  deactivateCommissionRule<T = CommissionRule>(id: string): Observable<T> {
    return this.http.post<T>(`${this.base}/commission-rules/${encodeURIComponent(id)}/deactivate`, {});
  }

  getBeneficiaries<T = Beneficiary>(query: PageQuery = {}): Observable<SpringPage<T> | T[]> {
    return this.http.get<SpringPage<T> | T[]>(`${this.base}/beneficiaries`, { params: this.params(query) });
  }

  reviewBeneficiary<T = Beneficiary>(id: string, request: unknown): Observable<T> {
    return this.http.patch<T>(`${this.base}/beneficiaries/${encodeURIComponent(id)}/review`, request);
  }

  getSettlements<T = Settlement>(query: PageQuery = {}): Observable<SpringPage<T> | T[]> {
    return this.http.get<SpringPage<T> | T[]>(`${this.base}/settlements`, { params: this.params(query) });
  }

  getSettlementAttempts<T = Record<string, unknown>>(id: string): Observable<T[]> {
    return this.http.get<T[]>(`${this.base}/settlements/${encodeURIComponent(id)}/attempts`);
  }

  getBatches<T = SettlementBatch>(): Observable<SpringPage<T> | T[]> {
    return this.http.get<SpringPage<T> | T[]>(`${this.base}/settlement-batches`);
  }

  createBatch<T = SettlementBatch>(settlementIds: string[]): Observable<T> {
    return this.http.post<T>(`${this.base}/settlement-batches`, { settlementIds });
  }

  approveBatch<T = SettlementBatch>(id: string): Observable<T> {
    return this.http.post<T>(`${this.base}/settlement-batches/${encodeURIComponent(id)}/approve`, {});
  }

  executeBatch<T = SettlementBatch>(id: string): Observable<T> {
    return this.http.post<T>(`${this.base}/settlement-batches/${encodeURIComponent(id)}/execute`, {});
  }

  retrySettlement<T = Settlement>(id: string): Observable<T> {
    return this.http.post<T>(`${this.base}/settlements/${encodeURIComponent(id)}/retry`, {});
  }

  reassignSettlementBeneficiary<T = Settlement>(id: string, beneficiaryId: string): Observable<T> {
    return this.http.patch<T>(`${this.base}/settlements/${encodeURIComponent(id)}/beneficiary`, { beneficiaryId });
  }

  getWebhookEvents<T = WebhookEvent>(query: PageQuery = {}): Observable<SpringPage<T> | T[]> {
    return this.http.get<SpringPage<T> | T[]>(`${this.base}/webhook-events`, { params: this.params(query) });
  }

  retryWebhook<T = WebhookEvent>(id: string): Observable<T> {
    return this.http.post<T>(`${this.base}/webhook-events/${encodeURIComponent(id)}/retry`, {});
  }

  getRefunds<T = Refund>(query: PageQuery = {}): Observable<SpringPage<T> | T[]> {
    return this.http.get<SpringPage<T> | T[]>(`${this.base}/refunds`, { params: this.params(query) });
  }

  requestFullRefund<T = Refund>(paymentId: string): Observable<T> {
    return this.http.post<T>(`${this.base}/payments/${encodeURIComponent(paymentId)}/refund`, {});
  }

  getDisputes<T = Dispute>(query: PageQuery = {}): Observable<SpringPage<T> | T[]> {
    return this.http.get<SpringPage<T> | T[]>(`${this.base}/disputes`, { params: this.params(query) });
  }

  reviewDispute<T = Dispute>(id: string, request: { reviewNote: string; clearForSettlement: boolean }): Observable<T> {
    return this.http.patch<T>(`${this.base}/disputes/${encodeURIComponent(id)}/review`, request);
  }

  getReconciliation<T = ReconciliationRecord>(query: PageQuery = {}): Observable<SpringPage<T>> {
    return this.http.get<SpringPage<T>>(`${this.base}/reconciliation-report`, { params: this.params(query) });
  }

  getProviderMatches<T = Record<string, unknown>>(query: { from: string; to: string; page?: number; perPage?: number }): Observable<SpringPage<T>> {
    return this.http.get<SpringPage<T>>(`${this.base}/provider-transaction-matches`, { params: this.params(query) });
  }

  recordExternalPayout<T = Record<string, unknown>>(request: unknown): Observable<T> {
    return this.http.post<T>('/api/v1/admin/organization-payouts', request);
  }

  getCustomerOrderReconciliation(): Observable<CustomerOrderReconciliationSummary> {
    return this.http.get<CustomerOrderReconciliationSummary>('/api/v1/admin/customer-order-reconciliation');
  }

  releaseCustomerOrderHold(orderId: string): Observable<void> {
    return this.http.post<void>(`/api/v1/admin/customer-order-reconciliation/${encodeURIComponent(orderId)}/release`, {});
  }

  refundCustomerOrderHold(orderId: string): Observable<void> {
    return this.http.post<void>(`/api/v1/admin/customer-order-reconciliation/${encodeURIComponent(orderId)}/refund`, {});
  }
}

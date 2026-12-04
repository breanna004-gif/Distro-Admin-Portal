import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi, describe, beforeEach, it, expect } from 'vitest';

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
} from '../../models/financial.model';
import { FinancialOperationsService } from '../../services/financial-operations';
import { FinancialOperations } from './financial-operations';

describe('FinancialOperations', () => {
  let component: FinancialOperations;
  let serviceMock: {
    getSettlements: ReturnType<typeof vi.fn>;
    getBatches: ReturnType<typeof vi.fn>;
    createBatch: ReturnType<typeof vi.fn>;
    approveBatch: ReturnType<typeof vi.fn>;
    executeBatch: ReturnType<typeof vi.fn>;
    retrySettlement: ReturnType<typeof vi.fn>;
    reassignSettlementBeneficiary: ReturnType<typeof vi.fn>;
    getJournals: ReturnType<typeof vi.fn>;
    getOrderAmounts: ReturnType<typeof vi.fn>;
    getCustomerWallet: ReturnType<typeof vi.fn>;
    getPlatformWallet: ReturnType<typeof vi.fn>;
    getJournal: ReturnType<typeof vi.fn>;
    getDisputes: ReturnType<typeof vi.fn>;
    reviewDispute: ReturnType<typeof vi.fn>;
    getRefunds: ReturnType<typeof vi.fn>;
    requestFullRefund: ReturnType<typeof vi.fn>;
    getReconciliation: ReturnType<typeof vi.fn>;
    recordExternalPayout: ReturnType<typeof vi.fn>;
    getCommissionRules: ReturnType<typeof vi.fn>;
    createCommissionRule: ReturnType<typeof vi.fn>;
    deactivateCommissionRule: ReturnType<typeof vi.fn>;
    getBeneficiaries: ReturnType<typeof vi.fn>;
    reviewBeneficiary: ReturnType<typeof vi.fn>;
    getWebhookEvents: ReturnType<typeof vi.fn>;
    retryWebhook: ReturnType<typeof vi.fn>;
    getCustomerOrderReconciliation: ReturnType<typeof vi.fn>;
    releaseCustomerOrderHold: ReturnType<typeof vi.fn>;
    refundCustomerOrderHold: ReturnType<typeof vi.fn>;
  };

  const mockSettlement: Settlement = {
    id: 'stl-1',
    organizationId: 'org-1',
    organizationName: 'Alpha Logistics',
    amount: 5000,
    currency: 'KES',
    status: 'PENDING',
    createdAt: '2026-03-01T10:00:00Z'
  };

  const mockBatch: SettlementBatch = {
    id: 'batch-1',
    batchNumber: 'BAT-2026-001',
    status: 'CREATED',
    totalAmount: 5000,
    currency: 'KES',
    settlementCount: 1,
    createdAt: '2026-03-01T12:00:00Z'
  };

  const mockJournal: JournalEntry = {
    id: 'jrn-1',
    entryNumber: 'JRN-1001',
    debitAccount: 'Receivables',
    creditAccount: 'Revenue',
    amount: 1500,
    currency: 'KES',
    description: 'Order fulfillment fee',
    createdAt: '2026-03-01T09:00:00Z'
  };

  const mockDispute: Dispute = {
    id: 'dsp-1',
    paymentId: 'pay-1',
    amount: 2500,
    currency: 'KES',
    claimant: 'Customer A',
    reason: 'Duplicate billing',
    status: 'OPEN'
  };

  const mockRefund: Refund = {
    id: 'ref-1',
    paymentId: 'pay-1',
    amount: 2500,
    currency: 'KES',
    status: 'PROCESSED',
    createdAt: '2026-03-01T11:00:00Z'
  };

  const mockReconciliation: ReconciliationRecord = {
    id: 'rec-1',
    date: '2026-03-01',
    provider: 'DARAJA',
    providerMode: 'LIVE',
    internalTotal: 100000,
    providerTotal: 100000,
    difference: 0,
    currency: 'KES',
    status: 'BALANCED'
  };

  const mockBeneficiary: Beneficiary = {
    id: 'ben-1',
    organizationId: 'org-1',
    organizationName: 'Alpha Logistics',
    accountName: 'Alpha Logistics Ltd',
    accountNumber: '1234567890',
    accountType: 'BANK',
    bankName: 'Equity Bank',
    status: 'PENDING_REVIEW'
  };

  const mockRule: CommissionRule = {
    id: 'rule-1',
    name: 'Distributor 2.5%',
    percentage: 2.5,
    fixedAmount: 0,
    currency: 'KES',
    organizationType: 'DISTRIBUTOR',
    active: true
  };

  const mockWebhook: WebhookEvent = {
    id: 'wh-1',
    provider: 'MPESA',
    eventType: 'payment.success',
    eventReference: 'TRX123456',
    status: 'RECEIVED',
    receivedAt: '2026-03-01T10:30:00Z'
  };

  beforeEach(() => {
    serviceMock = {
      getSettlements: vi.fn(() => of({ content: [mockSettlement], totalElements: 1, totalPages: 1 })),
      getBatches: vi.fn(() => of([mockBatch])),
      createBatch: vi.fn(() => of(mockBatch)),
      approveBatch: vi.fn(() => of(mockBatch)),
      executeBatch: vi.fn(() => of({ ...mockBatch, status: 'EXECUTED' })),
      retrySettlement: vi.fn(() => of({ ...mockSettlement, status: 'PROCESSING' })),
      reassignSettlementBeneficiary: vi.fn(() => of(mockSettlement)),
      getJournals: vi.fn(() => of({ content: [mockJournal], totalElements: 1, totalPages: 1 })),
      getOrderAmounts: vi.fn(() => of([])),
      getCustomerWallet: vi.fn(() => of({ collected: 14, platformFee: 0.3, distributorPayable: 13.7, currency: 'KES' })),
      getPlatformWallet: vi.fn(() => of({
        collected: 1500105,
        distributorPayable: 94.21,
        manufacturerPayable: 1455000,
        platformRevenue: 45004.79,
        heldForDelivery: 6,
        currency: 'KES'
      })),
      getJournal: vi.fn(() => of(mockJournal)),
      getDisputes: vi.fn(() => of([mockDispute])),
      reviewDispute: vi.fn(() => of({ ...mockDispute, status: 'RESOLVED' })),
      getRefunds: vi.fn(() => of([mockRefund])),
      requestFullRefund: vi.fn(() => of(mockRefund)),
      getReconciliation: vi.fn(() => of({ content: [mockReconciliation], totalElements: 1, totalPages: 1 })),
      recordExternalPayout: vi.fn(() => of({ id: 'payout-1', success: true })),
      getCommissionRules: vi.fn(() => of([mockRule])),
      createCommissionRule: vi.fn(() => of(mockRule)),
      deactivateCommissionRule: vi.fn(() => of({ ...mockRule, active: false })),
      getBeneficiaries: vi.fn(() => of([mockBeneficiary])),
      reviewBeneficiary: vi.fn(() => of({ ...mockBeneficiary, status: 'APPROVED' })),
      getWebhookEvents: vi.fn(() => of({ content: [mockWebhook], totalElements: 1, totalPages: 1 })),
      retryWebhook: vi.fn(() => of({ id: 'wh-1', success: true })),
      getCustomerOrderReconciliation: vi.fn(() => of({
        enabled: true,
        feeRatePercent: 3,
        platformFeesOnPendingOrders: 240,
        pendingByOrganization: { 'org-1': 7760 },
        clearedByOrganization: {},
        clearedPlatformDelivery: 0,
        failedOrderIds: [],
        heldOrderIds: ['order-1']
      })),
      releaseCustomerOrderHold: vi.fn(() => of(undefined)),
      refundCustomerOrderHold: vi.fn(() => of(undefined))
    };

    TestBed.configureTestingModule({
      imports: [FinancialOperations],
      providers: [
        { provide: FinancialOperationsService, useValue: serviceMock }
      ]
    });

    component = TestBed.createComponent(FinancialOperations).componentInstance;
  });

  it('initializes on settlements tab and loads initial data', () => {
    component.ngOnInit();

    expect(component.activeTab).toBe('settlements');
    expect(serviceMock.getSettlements).toHaveBeenCalled();
    expect(serviceMock.getBatches).toHaveBeenCalled();
    expect(component.settlements).toEqual([mockSettlement]);
    expect(component.batches).toEqual([mockBatch]);
    expect(component.loading).toBe(false);
  });

  describe('Tab Switching', () => {
    it('switches to ledger tab and loads journals', () => {
      component.switchTab('ledger');

      expect(component.activeTab).toBe('ledger');
      expect(serviceMock.getJournals).toHaveBeenCalled();
      expect(component.journals).toEqual([mockJournal]);
    });

    it('shows pending customer-order balances and releases a hold', () => {
      component.switchTab('customerOrders');

      expect(serviceMock.getCustomerOrderReconciliation).toHaveBeenCalled();
      expect(component.balanceRows(component.customerOrderSummary?.pendingByOrganization)).toEqual([
        { organizationId: 'org-1', amount: 7760 }
      ]);

      component.releaseCustomerOrder('order-1');
      expect(serviceMock.releaseCustomerOrderHold).toHaveBeenCalledWith('order-1');
    });

    it('switches to disputes tab and loads disputes and refunds', () => {
      component.switchTab('disputes');

      expect(component.activeTab).toBe('disputes');
      expect(serviceMock.getDisputes).toHaveBeenCalled();
      expect(serviceMock.getRefunds).toHaveBeenCalled();
      expect(component.disputes).toEqual([mockDispute]);
      expect(component.refunds).toEqual([mockRefund]);
    });

    it('switches to reconciliation tab and loads records', () => {
      component.switchTab('reconciliation');

      expect(component.activeTab).toBe('reconciliation');
      expect(serviceMock.getReconciliation).toHaveBeenCalled();
      expect(component.reconciliationRecords).toEqual([mockReconciliation]);
    });

    it('switches to beneficiaries tab and loads beneficiaries and commission rules', () => {
      component.switchTab('beneficiaries');

      expect(component.activeTab).toBe('beneficiaries');
      expect(serviceMock.getBeneficiaries).toHaveBeenCalled();
      expect(serviceMock.getCommissionRules).toHaveBeenCalled();
      expect(component.beneficiaries).toEqual([mockBeneficiary]);
      expect(component.commissionRules).toEqual([mockRule]);
    });

    it('switches to webhooks tab and loads webhook events', () => {
      component.switchTab('webhooks');

      expect(component.activeTab).toBe('webhooks');
      expect(serviceMock.getWebhookEvents).toHaveBeenCalled();
      expect(component.webhookEvents).toEqual([mockWebhook]);
    });
  });

  describe('Settlement Batch Operations', () => {
    it('toggles settlement selection', () => {
      expect(component.selectedSettlementIds.has('stl-1')).toBe(false);
      component.toggleSettlementSelection('stl-1');
      expect(component.selectedSettlementIds.has('stl-1')).toBe(true);
      component.toggleSettlementSelection('stl-1');
      expect(component.selectedSettlementIds.has('stl-1')).toBe(false);
    });

    it('creates batch when settlements are selected', () => {
      component.toggleSettlementSelection('stl-1');
      component.createBatch();

      expect(serviceMock.createBatch).toHaveBeenCalledWith(['stl-1']);
      expect(component.feedback).toContain('created successfully');
      expect(component.selectedSettlementIds.size).toBe(0);
    });

    it('does not create batch if no settlements are selected', () => {
      component.createBatch();
      expect(serviceMock.createBatch).not.toHaveBeenCalled();
    });

    it('approves a settlement batch', () => {
      component.approveBatch('batch-1');

      expect(serviceMock.approveBatch).toHaveBeenCalledWith('batch-1');
      expect(component.feedback).toBe('Settlement batch approved.');
    });

    it('executes a settlement batch', () => {
      component.executeBatch('batch-1');

      expect(serviceMock.executeBatch).toHaveBeenCalledWith('batch-1');
      expect(component.feedback).toBe('Settlement batch executed successfully.');
    });

    it('retries a failed settlement', () => {
      component.retrySettlement('stl-1');

      expect(serviceMock.retrySettlement).toHaveBeenCalledWith('stl-1');
      expect(component.feedback).toBe('Settlement retry initiated.');
    });

    it('reassigns a settlement beneficiary', () => {
      component.reassignModalSettlement = mockSettlement;
      component.newBeneficiaryId = 'ben-999';
      component.reassignBeneficiary();

      expect(serviceMock.reassignSettlementBeneficiary).toHaveBeenCalledWith('stl-1', 'ben-999');
      expect(component.feedback).toBe('Beneficiary reassigned successfully.');
      expect(component.reassignModalSettlement).toBeNull();
    });
  });

  describe('Ledger Operations', () => {
    it('inspects a single journal entry', () => {
      component.inspectJournal('jrn-1');

      expect(serviceMock.getJournal).toHaveBeenCalledWith('jrn-1');
      expect(component.selectedJournal).toEqual(mockJournal);
    });
  });

  describe('Disputes & Refunds Operations', () => {
    it('opens review dispute modal with prefilled data', () => {
      component.openReviewDispute({ ...mockDispute, reviewNote: 'In progress', clearForSettlement: true });

      expect(component.selectedDispute).toBeTruthy();
      expect(component.disputeReviewNote).toBe('In progress');
      expect(component.disputeClearForSettlement).toBe(true);
    });

    it('submits dispute review and refreshes dispute list', () => {
      component.openReviewDispute(mockDispute);
      component.disputeReviewNote = 'Valid charge verified';
      component.disputeClearForSettlement = true;
      component.submitDisputeReview();

      expect(serviceMock.reviewDispute).toHaveBeenCalledWith('dsp-1', {
        reviewNote: 'Valid charge verified',
        clearForSettlement: true
      });
      expect(component.feedback).toBe('Dispute review submitted.');
      expect(component.selectedDispute).toBeNull();
    });

    it('requests full refund for a payment', () => {
      component.refundPaymentId = 'pay-1';
      component.requestRefund();

      expect(serviceMock.requestFullRefund).toHaveBeenCalledWith('pay-1');
      expect(component.feedback).toContain('Refund requested for payment pay-1');
      expect(component.refundPaymentId).toBe('');
    });
  });

  describe('Reconciliation Operations', () => {
    it('submits external manual payout', () => {
      component.externalPayoutOrgId = 'org-1';
      component.externalPayoutAmount = 15000;
      component.externalPayoutCurrency = 'KES';
      component.externalPayoutReference = 'WIRE-99281';
      component.showPayoutModal = true;

      component.submitExternalPayout();

      expect(serviceMock.recordExternalPayout).toHaveBeenCalledWith({
        organizationId: 'org-1',
        amount: 15000,
        currency: 'KES',
        reference: 'WIRE-99281'
      });
      expect(component.feedback).toBe('External payout recorded successfully.');
      expect(component.showPayoutModal).toBe(false);
    });
  });

  describe('Beneficiaries & Rules Operations', () => {
    it('reviews and approves beneficiary', () => {
      component.reviewBeneficiary('ben-1', 'APPROVED');

      expect(serviceMock.reviewBeneficiary).toHaveBeenCalledWith('ben-1', { status: 'APPROVED' });
      expect(component.feedback).toBe('Beneficiary approved successfully.');
    });

    it('submits new commission rule', () => {
      component.newRule = {
        name: 'Manufacturer Standard',
        percentage: 3.0,
        fixedAmount: 100,
        currency: 'KES',
        organizationType: 'MANUFACTURER'
      };
      component.showRuleModal = true;

      component.submitCommissionRule();

      expect(serviceMock.createCommissionRule).toHaveBeenCalledWith(component.newRule);
      expect(component.feedback).toBe('Commission rule created.');
      expect(component.showRuleModal).toBe(false);
    });

    it('deactivates an active commission rule', () => {
      component.deactivateRule('rule-1');

      expect(serviceMock.deactivateCommissionRule).toHaveBeenCalledWith('rule-1');
      expect(component.feedback).toBe('Commission rule deactivated.');
    });
  });

  describe('Webhook Operations', () => {
    it('retries failed webhook event', () => {
      component.retryWebhook('wh-1');

      expect(serviceMock.retryWebhook).toHaveBeenCalledWith('wh-1');
      expect(component.feedback).toBe('Webhook retry event dispatched.');
    });
  });

  describe('Pagination & Error Handling', () => {
    it('changes page and reloads active tab', () => {
      component.activeTab = 'settlements';
      component.page = 0;
      component.changePage(1);

      expect(component.page).toBe(1);
      expect(serviceMock.getSettlements).toHaveBeenCalled();
    });

    it('handles service errors gracefully', () => {
      serviceMock.getSettlements.mockReturnValue(throwError(() => ({ error: { message: 'Network breakdown' } })));
      component.loadSettlements();

      expect(component.error).toBe('Network breakdown');
      expect(component.loading).toBe(false);
    });
  });
});

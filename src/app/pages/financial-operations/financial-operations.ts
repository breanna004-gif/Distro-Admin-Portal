import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  Beneficiary,
  CommissionRule,
  Dispute,
  JournalEntry,
  JournalLine,
  ReconciliationRecord,
  Refund,
  Settlement,
  SettlementBatch,
  WebhookEvent
} from '../../models/financial.model';
import {
  CustomerOrderReconciliationSummary,
  FinancialOperationsService,
  OrganizationBalance,
  PageQuery,
  SpringPage
} from '../../services/financial-operations';

export type FinancialTab =
  | 'settlements'
  | 'ledger'
  | 'disputes'
  | 'reconciliation'
  | 'beneficiaries'
  | 'webhooks'
  | 'customerOrders';

@Component({
  selector: 'app-financial-operations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './financial-operations.html',
  styleUrl: './financial-operations.css'
})
export class FinancialOperations implements OnInit {
  private service = inject(FinancialOperationsService);
  private cdr = inject(ChangeDetectorRef);

  activeTab: FinancialTab = 'settlements';
  loading = false;
  actionLoading = false;
  error = '';
  feedback = '';

  // Pagination & Filtering
  page = 0;
  size = 20;
  totalPages = 0;
  totalElements = 0;
  statusFilter = '';
  searchQuery = '';
  fromDate = '';
  toDate = '';

  // Tab 1: Settlements & Batches
  settlements: Settlement[] = [];
  batches: SettlementBatch[] = [];
  selectedSettlementIds = new Set<string>();
  reassignModalSettlement: Settlement | null = null;
  newBeneficiaryId = '';

  // Tab 2: Ledger
  journals: JournalEntry[] = [];
  selectedJournal: JournalEntry | null = null;
  walletCollected = 0;
  walletDistributor = 0;
  walletManufacturer = 0;
  walletRemains = 0;
  walletHeld = 0;
  walletCurrency = 'KES';

  // Tab 3: Disputes & Refunds
  disputes: Dispute[] = [];
  refunds: Refund[] = [];
  selectedDispute: Dispute | null = null;
  disputeReviewNote = '';
  disputeClearForSettlement = false;
  refundPaymentId = '';

  // Tab 4: Reconciliation
  reconciliationRecords: ReconciliationRecord[] = [];
  externalPayoutOrgId = '';
  externalPayoutAmount: number | null = null;
  externalPayoutCurrency = 'KES';
  externalPayoutReference = '';
  showPayoutModal = false;

  // Tab 5: Beneficiaries & Rules
  beneficiaries: Beneficiary[] = [];
  commissionRules: CommissionRule[] = [];
  showRuleModal = false;
  newRule = {
    name: '',
    percentage: 2.5,
    fixedAmount: 0,
    currency: 'KES',
    organizationType: 'DISTRIBUTOR'
  };

  // Tab 6: Webhooks
  webhookEvents: WebhookEvent[] = [];

  customerOrderSummary: CustomerOrderReconciliationSummary | null = null;

  ngOnInit(): void {
    this.switchTab('settlements');
  }

  switchTab(tab: FinancialTab): void {
    this.activeTab = tab;
    this.error = '';
    this.feedback = '';
    this.page = 0;
    this.selectedSettlementIds.clear();
    this.loadActiveTabData();
  }

  loadActiveTabData(): void {
    switch (this.activeTab) {
      case 'settlements':
        this.loadSettlements();
        this.loadBatches();
        break;
      case 'ledger':
        this.loadJournals();
        break;
      case 'disputes':
        this.loadDisputes();
        this.loadRefunds();
        break;
      case 'reconciliation':
        this.loadReconciliation();
        break;
      case 'beneficiaries':
        this.loadBeneficiaries();
        this.loadCommissionRules();
        break;
      case 'webhooks':
        this.loadWebhooks();
        break;
      case 'customerOrders':
        this.loadCustomerOrders();
        break;
    }
  }

  balanceRows(balances: Record<string, number> | null | undefined): OrganizationBalance[] {
    return Object.entries(balances ?? {}).map(([organizationId, amount]) => ({ organizationId, amount }));
  }

  get walletNet(): number {
    return this.walletRemains;
  }

  private currentQuery(): PageQuery {
    return {
      page: this.page,
      size: this.size,
      status: this.statusFilter || undefined,
      search: this.searchQuery.trim() || undefined,
      from: this.fromDate || undefined,
      to: this.toDate || undefined
    };
  }

  // --- Settlements & Batches ---
  loadSettlements(): void {
    this.loading = true;
    this.service.getSettlements(this.currentQuery()).subscribe({
      next: res => {
        this.settlements = Array.isArray(res) ? res : res.content || [];
        this.totalPages = Array.isArray(res) ? 1 : res.totalPages || 1;
        this.totalElements = Array.isArray(res) ? res.length : res.totalElements || 0;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to load settlements.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  loadBatches(): void {
    this.service.getBatches().subscribe({
      next: res => {
        this.batches = Array.isArray(res) ? res : res.content || [];
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  toggleSettlementSelection(id: string): void {
    if (this.selectedSettlementIds.has(id)) {
      this.selectedSettlementIds.delete(id);
    } else {
      this.selectedSettlementIds.add(id);
    }
  }

  createBatch(): void {
    if (this.selectedSettlementIds.size === 0) return;
    this.actionLoading = true;
    this.service.createBatch(Array.from(this.selectedSettlementIds)).subscribe({
      next: batch => {
        this.feedback = `Batch ${batch.batchNumber || batch.id} created successfully with ${this.selectedSettlementIds.size} settlements.`;
        this.selectedSettlementIds.clear();
        this.actionLoading = false;
        this.loadSettlements();
        this.loadBatches();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to create settlement batch.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  approveBatch(batchId: string): void {
    this.actionLoading = true;
    this.service.approveBatch(batchId).subscribe({
      next: () => {
        this.feedback = 'Settlement batch approved.';
        this.actionLoading = false;
        this.loadBatches();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to approve batch.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  executeBatch(batchId: string): void {
    this.actionLoading = true;
    this.service.executeBatch(batchId).subscribe({
      next: () => {
        this.feedback = 'Settlement batch executed successfully.';
        this.actionLoading = false;
        this.loadBatches();
        this.loadSettlements();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to execute batch.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  retrySettlement(settlementId: string): void {
    this.actionLoading = true;
    this.service.retrySettlement(settlementId).subscribe({
      next: () => {
        this.feedback = 'Settlement retry initiated.';
        this.actionLoading = false;
        this.loadSettlements();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to retry settlement.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  reassignBeneficiary(): void {
    if (!this.reassignModalSettlement || !this.newBeneficiaryId.trim()) return;
    this.actionLoading = true;
    this.service
      .reassignSettlementBeneficiary(this.reassignModalSettlement.id, this.newBeneficiaryId.trim())
      .subscribe({
        next: () => {
          this.feedback = 'Beneficiary reassigned successfully.';
          this.reassignModalSettlement = null;
          this.newBeneficiaryId = '';
          this.actionLoading = false;
          this.loadSettlements();
        },
        error: err => {
          this.error = err?.error?.message || 'Failed to reassign beneficiary.';
          this.actionLoading = false;
          this.cdr.markForCheck();
        }
      });
  }

  // --- Ledger ---
  loadJournals(): void {
    this.loading = true;
    this.service.getJournals(this.currentQuery()).subscribe({
      next: res => {
        this.journals = (res.content || []).map(journal => this.normalizeJournal(journal));
        this.totalPages = res.totalPages || 1;
        this.totalElements = res.totalElements || 0;
        this.loading = false;
        this.loadWallet();
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to load ledger journals.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  inspectJournal(id: string): void {
    this.service.getJournal(id).subscribe({
      next: journal => {
        this.selectedJournal = this.normalizeJournal(journal);
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  // --- Disputes & Refunds ---
  loadDisputes(): void {
    this.loading = true;
    this.service.getDisputes(this.currentQuery()).subscribe({
      next: res => {
        this.disputes = Array.isArray(res) ? res : res.content || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to load disputes.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  loadRefunds(): void {
    this.service.getRefunds(this.currentQuery()).subscribe({
      next: res => {
        this.refunds = Array.isArray(res) ? res : res.content || [];
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  openReviewDispute(dispute: Dispute): void {
    this.selectedDispute = dispute;
    this.disputeReviewNote = dispute.reviewNote || '';
    this.disputeClearForSettlement = !!dispute.clearForSettlement;
  }

  submitDisputeReview(): void {
    if (!this.selectedDispute) return;
    this.actionLoading = true;
    this.service
      .reviewDispute(this.selectedDispute.id, {
        reviewNote: this.disputeReviewNote,
        clearForSettlement: this.disputeClearForSettlement
      })
      .subscribe({
        next: () => {
          this.feedback = 'Dispute review submitted.';
          this.selectedDispute = null;
          this.actionLoading = false;
          this.loadDisputes();
        },
        error: err => {
          this.error = err?.error?.message || 'Failed to submit dispute review.';
          this.actionLoading = false;
          this.cdr.markForCheck();
        }
      });
  }

  requestRefund(): void {
    if (!this.refundPaymentId.trim()) return;
    this.actionLoading = true;
    this.service.requestFullRefund(this.refundPaymentId.trim()).subscribe({
      next: () => {
        this.feedback = `Refund requested for payment ${this.refundPaymentId}.`;
        this.refundPaymentId = '';
        this.actionLoading = false;
        this.loadRefunds();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to process refund request.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  // --- Reconciliation ---
  loadReconciliation(): void {
    this.loading = true;
    this.service.getReconciliation(this.currentQuery()).subscribe({
      next: res => {
        this.reconciliationRecords = res.content || [];
        this.totalPages = res.totalPages || 1;
        this.totalElements = res.totalElements || 0;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to load reconciliation records.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  submitExternalPayout(): void {
    if (!this.externalPayoutOrgId.trim() || !this.externalPayoutAmount) return;
    this.actionLoading = true;
    this.service
      .recordExternalPayout({
        organizationId: this.externalPayoutOrgId.trim(),
        amount: Number(this.externalPayoutAmount),
        currency: this.externalPayoutCurrency,
        reference: this.externalPayoutReference.trim()
      })
      .subscribe({
        next: () => {
          this.feedback = 'External payout recorded successfully.';
          this.showPayoutModal = false;
          this.externalPayoutOrgId = '';
          this.externalPayoutAmount = null;
          this.externalPayoutReference = '';
          this.actionLoading = false;
          this.loadReconciliation();
        },
        error: err => {
          this.error = err?.error?.message || 'Failed to record payout.';
          this.actionLoading = false;
          this.cdr.markForCheck();
        }
      });
  }

  // --- Beneficiaries & Rules ---
  loadBeneficiaries(): void {
    this.loading = true;
    this.service.getBeneficiaries(this.currentQuery()).subscribe({
      next: res => {
        this.beneficiaries = Array.isArray(res) ? res : res.content || [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to load beneficiaries.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  loadCommissionRules(): void {
    this.service.getCommissionRules().subscribe({
      next: rules => {
        this.commissionRules = rules || [];
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  reviewBeneficiary(beneficiaryId: string, status: 'APPROVED' | 'REJECTED'): void {
    this.actionLoading = true;
    this.service.reviewBeneficiary(beneficiaryId, { status }).subscribe({
      next: () => {
        this.feedback = `Beneficiary ${status.toLowerCase()} successfully.`;
        this.actionLoading = false;
        this.loadBeneficiaries();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to review beneficiary.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  submitCommissionRule(): void {
    if (!this.newRule.name.trim()) return;
    this.actionLoading = true;
    this.service.createCommissionRule(this.newRule).subscribe({
      next: () => {
        this.feedback = 'Commission rule created.';
        this.showRuleModal = false;
        this.actionLoading = false;
        this.loadCommissionRules();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to create commission rule.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  deactivateRule(ruleId: string): void {
    this.actionLoading = true;
    this.service.deactivateCommissionRule(ruleId).subscribe({
      next: () => {
        this.feedback = 'Commission rule deactivated.';
        this.actionLoading = false;
        this.loadCommissionRules();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to deactivate rule.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  // --- Webhooks ---
  loadWebhooks(): void {
    this.loading = true;
    this.service.getWebhookEvents(this.currentQuery()).subscribe({
      next: res => {
        this.webhookEvents = Array.isArray(res) ? res : res.content || [];
        this.totalPages = Array.isArray(res) ? 1 : res.totalPages || 1;
        this.totalElements = Array.isArray(res) ? res.length : res.totalElements || 0;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to load webhook events.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  retryWebhook(eventId: string): void {
    this.actionLoading = true;
    this.service.retryWebhook(eventId).subscribe({
      next: () => {
        this.feedback = 'Webhook retry event dispatched.';
        this.actionLoading = false;
        this.loadWebhooks();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to retry webhook.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  loadCustomerOrders(): void {
    this.loading = true;
    this.customerOrderSummary = null;
    this.service.getCustomerOrderReconciliation().subscribe({
      next: summary => {
        this.customerOrderSummary = summary;
        this.totalPages = 1;
        this.totalElements = 0;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to load customer order balances.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  releaseCustomerOrder(orderId: string): void {
    this.actionLoading = true;
    this.service.releaseCustomerOrderHold(orderId).subscribe({
      next: () => {
        this.feedback = 'Hold released. The distributor share is pending again.';
        this.actionLoading = false;
        this.loadCustomerOrders();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to release the hold.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  refundCustomerOrder(orderId: string): void {
    this.actionLoading = true;
    this.service.refundCustomerOrderHold(orderId).subscribe({
      next: () => {
        this.feedback = 'Hold marked refunded. The distributor was not credited.';
        this.actionLoading = false;
        this.loadCustomerOrders();
      },
      error: err => {
        this.error = err?.error?.message || 'Failed to refund the hold.';
        this.actionLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  changePage(delta: number): void {
    this.page += delta;
    this.loadActiveTabData();
  }

  private loadWallet(): void {
    this.service.getPlatformWallet().subscribe({
      next: wallet => {
        this.walletCurrency = wallet.currency || 'KES';
        this.walletCollected = wallet.collected;
        this.walletDistributor = wallet.distributorPayable;
        this.walletManufacturer = wallet.manufacturerPayable;
        this.walletRemains = wallet.platformRevenue;
        this.walletHeld = wallet.heldForDelivery;
        this.cdr.markForCheck();
      },
      error: () => this.loadWalletFromJournals()
    });
  }

  private loadWalletFromJournals(): void {
    this.service.getJournals({ page: 0, size: 100 }).subscribe({
      next: res => {
        const journals = (res.content || []).map(journal => this.normalizeJournal(journal));
        this.applyWallet(journals);
        this.service.getOrderAmounts().subscribe({
          next: orders => {
            this.applyPaidSplit(journals, orders);
            this.cdr.markForCheck();
          },
          error: () => {
            this.applyPaidSplit(journals, []);
            this.cdr.markForCheck();
          }
        });
        this.cdr.markForCheck();
      }
    });
  }

  private applyWallet(journals: JournalEntry[]): void {
    let collected = 0;
    let currency = this.walletCurrency;
    for (const journal of journals) {
      if (journal.currency) currency = journal.currency;
      for (const line of journal.entries ?? []) {
        const amount = Number(line.amount);
        if (!Number.isFinite(amount)) continue;
        if (line.accountType === 'PROVIDER_CLEARING') {
          collected += line.direction === 'DEBIT' ? amount : -amount;
        }
      }
    }
    this.walletCollected = this.roundMoney(collected);
    this.walletCurrency = currency;
    this.applyPaidSplit(journals, []);
  }

  private applyPaidSplit(journals: JournalEntry[], orders: Array<{ subtotal: number; delivery: number; total: number; status: string }>): void {
    const collections = journals.filter(journal =>
      (journal.entries ?? []).some(line => line.accountType === 'PROVIDER_CLEARING' && line.direction === 'DEBIT')
    );
    const unused = orders.filter(order => order.status !== 'CANCELLED' && order.total > 0);
    let goods = 0;
    let delivery = 0;
    for (const journal of collections) {
      const index = unused.findIndex(order => Math.abs(order.total - journal.amount) < 0.001);
      if (index >= 0) {
        goods += unused[index].subtotal;
        delivery += unused[index].delivery;
        unused.splice(index, 1);
      } else {
        goods += journal.amount;
      }
    }
    const fee = this.goodsFee(goods);
    this.walletDistributor = this.roundMoney(goods - fee + delivery);
    this.walletRemains = fee;
  }

  private goodsFee(goods: number): number {
    return this.roundMoney((goods * 3) / 100);
  }

  private roundMoney(amount: number): number {
    return Math.round((amount + Number.EPSILON) * 100) / 100;
  }

  private normalizeJournal(journal: JournalEntry): JournalEntry {
    const entries = journal.entries ?? [];
    if (journal.amount != null && journal.debitAccount && journal.creditAccount && entries.length === 0) {
      return journal;
    }
    const debit = entries.find(line => line.direction === 'DEBIT');
    const credits = entries.filter(line => line.direction === 'CREDIT' && Number(line.amount) > 0);
    const credit = credits[0];
    const amount = Number(journal.amount ?? debit?.amount ?? credit?.amount);
    const creditAccount = credits.length > 1
      ? [...new Set(credits.map(line => this.accountLabel(line)))].join(' and ')
      : (journal.creditAccount || this.accountLabel(credit));
    return {
      ...journal,
      amount: Number.isFinite(amount) ? amount : 0,
      currency: journal.currency || 'KES',
      debitAccount: journal.debitAccount || this.accountLabel(debit),
      creditAccount,
      entryType: journal.entryType || this.entryLabel(journal.eventType),
      transactionReference: journal.transactionReference || journal.sourceType,
      entries
    };
  }

  private accountLabel(line: JournalLine | undefined): string {
    const labels: Record<string, string> = {
      PROVIDER_CLEARING: 'Provider clearing',
      ORGANIZATION_PAYABLE: 'Organization payable',
      PLATFORM_REVENUE: 'Platform revenue',
      PAYMENT_PROCESSING_PAYABLE: 'Payment processing',
      PAYOUT_CLEARING: 'Payout clearing',
      PLATFORM_FEE_RECEIVABLE: 'Platform fee',
      PLATFORM_CLEARING: 'Platform clearing'
    };
    if (!line?.accountType) return '';
    return labels[line.accountType] || line.accountType.replace(/_/g, ' ').toLowerCase();
  }

  private entryLabel(eventType: string | undefined): string {
    if (!eventType) return '';
    return eventType.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
  }
}

import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PaymentsService } from '../../services/payments';
import { Payment } from '../../models/payment.model';
import { FinancialOperations } from '../financial-operations/financial-operations';

@Component({
  selector: 'app-payments',
  imports: [FormsModule, DecimalPipe, DatePipe, FinancialOperations],
  templateUrl: './payments.html',
  styleUrl: './payments.css'
})
export class Payments implements OnInit {
  private service = inject(PaymentsService);
  private cdr = inject(ChangeDetectorRef);
  private route = inject(ActivatedRoute, { optional: true });
  private router = inject(Router, { optional: true });

  currentSection: 'activity' | 'operations' = 'activity';
  payments: Payment[] = [];
  selected: Payment | null = null;
  loading = false; detailLoading = false; error = ''; detailError = '';
  page = 0; size = 50; totalPages = 0; totalElements = 0;
  applied: Record<string, string> = {};
  filters: Record<string, string>;
  readonly today = new Date();
  constructor() {
    const to = new Date();
    const from = new Date(to.getTime() - 7 * 86400000);
    this.filters = { from: this.localDate(from), to: this.localDate(to), transactionType: '', provider: '', providerMode: '', status: '', organizationId: '', search: '' };
  }
  ngOnInit(): void {
    const initialTab = this.route?.snapshot.queryParamMap.get('tab');
    if (initialTab === 'operations') {
      this.currentSection = 'operations';
    }
    this.applyFilters();
  }
  setSection(section: 'activity' | 'operations'): void {
    this.currentSection = section;
    this.router?.navigate([], {
      queryParams: { tab: section },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }
  private localDate(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
  private iso(value: string, end = false): string { if (!value) return ''; const date = new Date(value + 'T00:00:00Z'); if (end) date.setUTCDate(date.getUTCDate() + 1); return date.toISOString().replace('.000Z', 'Z'); }
  applyFilters(): void {
    this.applied = { ...this.filters };
    this.page = 0;
    this.loadActivity();
  }
  resetFilters(): void {
    const to = new Date(); const from = new Date(to.getTime() - 7 * 86400000);
    this.filters = { from: this.localDate(from), to: this.localDate(to), transactionType: '', provider: '', providerMode: '', status: '', organizationId: '', search: '' };
    this.applyFilters();
  }
  loadActivity(): void {
    const from = this.iso(this.applied['from']); const to = this.iso(this.applied['to'], true);
    if (from && to && new Date(to).getTime() - new Date(from).getTime() > 31 * 86400000) { this.error = 'Date range cannot exceed 31 days.'; return; }
    this.loading = true; this.error = '';
    this.service.getActivity({ from, to, transactionType: this.applied['transactionType'], provider: this.applied['provider'], providerMode: this.applied['providerMode'], status: this.applied['status'], organizationId: this.applied['organizationId'], search: this.applied['search'], page: this.page, size: this.size }).subscribe({
      next: result => { this.payments = result.content; this.totalPages = result.totalPages; this.totalElements = result.totalElements; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.error = e?.error?.message || 'Unable to load activity. Check your access and retry.'; this.payments = []; this.loading = false; this.cdr.markForCheck(); }
    });
  }
  openDetail(row: Payment): void {
    this.selected = row; this.detailError = ''; if (row.transactionType === 'MARKETPLACE_CHECKOUT') { this.detailLoading = false; return; } this.detailLoading = true;
    this.service.getPayment(row.id).subscribe({ next: payment => { this.selected = payment; this.detailLoading = false; this.cdr.markForCheck(); }, error: e => { this.detailError = e?.error?.message || 'Detail is unavailable.'; this.detailLoading = false; this.cdr.markForCheck(); } });
  }
  closeDetail(): void { this.selected = null; this.detailError = ''; }
  changePage(delta: number): void { this.page += delta; this.loadActivity(); }
  mode(p: Payment): string { return p.demo || p.providerMode === 'DEMO' ? 'DEMO' : p.providerMode || 'Not available'; }
  label(type?: string): string { return type === 'MARKETPLACE_CHECKOUT' ? 'Marketplace checkout' : type === 'CUSTOMER_ORDER' ? 'Customer order' : 'Not available'; }
  value(value: unknown): string { return value === undefined || value === null || value === '' ? 'Not available' : String(value); }
}



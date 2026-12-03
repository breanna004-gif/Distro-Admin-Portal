import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  QueryList,
  ViewChildren,
  inject
} from '@angular/core';
import { DecimalPipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BaseChartDirective } from 'ng2-charts';
import {
  Chart,
  ChartConfiguration,
  ChartData,
  registerables
} from 'chart.js';
import { catchError, forkJoin, finalize, of } from 'rxjs';

import { ReportsService } from '../../services/reports';
import { ThemeService } from '../../services/theme';
import { ReportColumn, ReportRow } from '../../models/report.model';
import { ReportDownload } from '../../shared/components/report-download/report-download';

Chart.register(...registerables);

interface MonthlyRevenue {
  month: string;
  revenue: number;
}

interface MonthlyOrders {
  month: string;
  orders: number;
}

interface StatusCount {
  status: string;
  count: number;
}

interface OrganizationReportRow {
  name: string;
  type: string;
  orders: number;
  revenue: number;
}

interface InventorySummary {
  totalProducts: number;
  totalUnits: number;
  lowStock: number;
  outOfStock: number;
  inventoryValue: number;
}

export type ReportTab = 'ALL' | 'FINANCIAL' | 'OPERATIONS' | 'INVENTORY';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [
    FormsModule,
    DecimalPipe,
    NgClass,
    BaseChartDirective,
    ReportDownload
  ],
  templateUrl: './reports.html',
  styleUrl: './reports.css'
})
export class Reports implements OnInit {
  readonly reportColumns: ReportColumn[] = [
    { key: 'category', header: 'Category' },
    { key: 'metric', header: 'Metric' },
    { key: 'value', header: 'Value' },
    { key: 'period', header: 'Period' }
  ];

  private reportsService = inject(ReportsService);
  private themeService = inject(ThemeService, { optional: true });
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  @ViewChildren(BaseChartDirective) charts?: QueryList<BaseChartDirective>;

  loading = false;
  errorMessage = '';
  selectedPeriod = '12_MONTHS';
  activeTab: ReportTab = 'ALL';

  totalRevenue = 0;
  totalOrders = 0;
  totalPayments = 0;
  totalDeliveries = 0;
  totalCustomers = 0;
  totalOrganizations = 0;
  confirmedPayments = 0;
  completedDeliveries = 0;

  revenueChange = 0;
  ordersChange = 0;
  paymentsChange = 0;
  deliveriesChange = 0;

  revenueData: MonthlyRevenue[] = [];
  orderData: MonthlyOrders[] = [];
  paymentStatusData: StatusCount[] = [];
  deliveryStatusData: StatusCount[] = [];
  organizationBreakdown: OrganizationReportRow[] = [];

  revenueChartType: 'line' = 'line';
  revenueChartData: ChartData<'line'> = {
    labels: [],
    datasets: [{
      label: 'Revenue (KES)',
      data: [],
      borderColor: '#3b82f6',
      backgroundColor: 'rgba(59, 130, 246, 0.18)',
      fill: true,
      tension: 0.35
    }]
  };
  revenueChartOptions: ChartConfiguration<'line'>['options'] =
    this.buildLineOptions(false);

  orderChartType: 'bar' = 'bar';
  orderChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [{
      label: 'Orders',
      data: [],
      backgroundColor: '#8b5cf6',
      borderRadius: 6
    }]
  };
  orderChartOptions: ChartConfiguration<'bar'>['options'] =
    this.buildBarOptions(false);

  inventorySummary: InventorySummary = {
    totalProducts: 0,
    totalUnits: 0,
    lowStock: 0,
    outOfStock: 0,
    inventoryValue: 0
  };

  get reportData(): ReportRow[] {
    const period = this.getPeriodLabel();
    return [
      { category: 'Overview', metric: 'Total Revenue (KES)', value: this.totalRevenue, period },
      { category: 'Overview', metric: 'Total Orders', value: this.totalOrders, period },
      { category: 'Overview', metric: 'Total Payments', value: this.totalPayments, period },
      { category: 'Overview', metric: 'Total Deliveries', value: this.totalDeliveries, period },
      { category: 'Overview', metric: 'Total Customers', value: this.totalCustomers, period },
      { category: 'Overview', metric: 'Active Organizations', value: this.totalOrganizations, period },
      { category: 'Payments', metric: 'Confirmed Payments', value: this.confirmedPayments, period },
      { category: 'Deliveries', metric: 'Completed Deliveries', value: this.completedDeliveries, period },
      { category: 'Inventory', metric: 'Total Products', value: this.inventorySummary.totalProducts, period },
      { category: 'Inventory', metric: 'Total Units', value: this.inventorySummary.totalUnits, period },
      { category: 'Inventory', metric: 'Low Stock Items', value: this.inventorySummary.lowStock, period },
      { category: 'Inventory', metric: 'Out of Stock Items', value: this.inventorySummary.outOfStock, period },
      { category: 'Inventory', metric: 'Inventory Value (KES)', value: this.inventorySummary.inventoryValue, period },
      ...this.revenueData.map(item => ({
        category: 'Revenue',
        metric: item.month,
        value: item.revenue,
        period
      })),
      ...this.orderData.map(item => ({
        category: 'Orders',
        metric: item.month,
        value: item.orders,
        period
      })),
      ...this.paymentStatusData.map(item => ({
        category: 'Payment Status',
        metric: item.status,
        value: item.count,
        period
      })),
      ...this.deliveryStatusData.map(item => ({
        category: 'Delivery Status',
        metric: item.status,
        value: item.count,
        period
      })),
      ...this.organizationBreakdown.map(org => ({
        category: 'Organizations',
        metric: `${org.name} (${org.orders} orders)`,
        value: org.revenue,
        period
      }))
    ];
  }

  ngOnInit(): void {
    this.syncChartTheme(this.themeService?.isDarkMode() ?? false);
    this.themeService?.isDark$
      ?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(isDark => {
        this.syncChartTheme(isDark);
      });

    this.loadReports();
  }

  setTab(tab: ReportTab): void {
    this.activeTab = tab;
  }

  loadReports(): void {
    this.loading = true;
    this.errorMessage = '';
    this.cdr.detectChanges();

    const deliveries$ =
      typeof this.reportsService.getDeliveryReport === 'function'
        ? this.reportsService
            .getDeliveryReport(this.selectedPeriod)
            .pipe(catchError(() => of(null)))
        : of(null);

    const organizations$ =
      typeof this.reportsService.getOrganizationAnalytics === 'function'
        ? this.reportsService
            .getOrganizationAnalytics(this.selectedPeriod)
            .pipe(catchError(() => of(null)))
        : of(null);

    forkJoin({
      overview: this.reportsService.getReportOverview(this.selectedPeriod),
      revenue: this.reportsService.getRevenueReport(this.selectedPeriod),
      orders: this.reportsService.getOrderReport(this.selectedPeriod),
      inventory: this.reportsService.getInventoryReport().pipe(
        catchError(error => {
          console.error('[Reports] Failed to load inventory report:', error);
          return of(null);
        })
      ),
      deliveries: deliveries$,
      organizations: organizations$
    })
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: result => {
          try {
            const revenue = this.normalizeMonthlySeries(
              result.revenue,
              'revenue'
            );
            const orders = this.normalizeMonthlySeries(
              result.orders,
              'orders'
            );

            this.applyReportResponse(result.overview, result.inventory);

            this.revenueData = revenue;
            this.orderData = orders;
            this.paymentStatusData = this.normalizeStatusCounts(
              result.revenue
            );
            this.deliveryStatusData = this.normalizeStatusCounts(
              result.deliveries
            );
            this.organizationBreakdown = this.normalizeOrganizationRows(
              result.organizations
            );

            this.revenueChartData = {
              labels: revenue.map(item => item.month),
              datasets: [{
                label: 'Revenue (KES)',
                data: revenue.map(item => item.revenue),
                borderColor: '#3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.18)',
                fill: true,
                tension: 0.35
              }]
            };

            this.orderChartData = {
              labels: orders.map(item => item.month),
              datasets: [{
                label: 'Orders',
                data: orders.map(item => item.orders),
                backgroundColor: '#8b5cf6',
                borderRadius: 6,
                maxBarThickness: 40
              }]
            };

            this.cdr.detectChanges();
          } catch (error) {
            console.error('[Reports] Invalid report response:', error);
            this.errorMessage =
              'The report data was returned in an unsupported format.';
            this.revenueData = [];
            this.orderData = [];
            this.cdr.detectChanges();
          }
        },
        error: error => {
          console.error('[Reports] Failed to load reports:', error);
          this.errorMessage = 'Failed to load reports. Please try again.';
          this.cdr.detectChanges();
        }
      });
  }

  private normalizeMonthlySeries(
    response: unknown,
    metric: 'revenue'
  ): MonthlyRevenue[];
  private normalizeMonthlySeries(
    response: unknown,
    metric: 'orders'
  ): MonthlyOrders[];
  private normalizeMonthlySeries(
    response: unknown,
    metric: 'revenue' | 'orders'
  ): Array<MonthlyRevenue | MonthlyOrders> {
    const aggregate = this.readAggregate(response, metric);
    if (aggregate !== null) {
      return metric === 'revenue'
        ? [{ month: this.getPeriodLabel(), revenue: aggregate }]
        : [{ month: this.getPeriodLabel(), orders: aggregate }];
    }

    const candidates = metric === 'revenue'
      ? ['revenue', 'monthlyRevenue', 'revenueData']
      : ['orders', 'monthlyOrders', 'orderData'];
    const rows = this.findSeriesRows(response, candidates);

    return rows.map((row, index) => {
      if (typeof row !== 'object' || row === null) {
        throw new TypeError(`Invalid ${metric} report row at index ${index}.`);
      }

      const record = row as Record<string, unknown>;
      const month = record['month'] ?? record['period'] ??
        record['label'] ?? record['date'] ?? `Period ${index + 1}`;
      const value = metric === 'revenue'
        ? record['revenue'] ?? record['amount'] ?? record['totalRevenue'] ??
          record['value']
        : record['orders'] ?? record['count'] ?? record['totalOrders'] ??
          record['value'];
      const numericValue = Number(value);

      if (value === undefined || value === null || !Number.isFinite(numericValue)) {
        throw new TypeError(`Invalid ${metric} value at index ${index}.`);
      }

      return metric === 'revenue'
        ? { month: String(month), revenue: numericValue }
        : { month: String(month), orders: numericValue };
    });
  }

  private readAggregate(
    response: unknown,
    metric: 'revenue' | 'orders'
  ): number | null {
    if (typeof response !== 'object' || response === null) {
      return null;
    }

    const record = response as Record<string, unknown>;
    const value = metric === 'revenue'
      ? record['amount'] ?? record['totalRevenue']
      : record['orders'] ?? record['totalOrders'];

    if (value === undefined || value === null || value === '') {
      return null;
    }

    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) {
      throw new TypeError(`Invalid ${metric} aggregate value.`);
    }

    return numericValue;
  }

  private normalizeStatusCounts(response: unknown): StatusCount[] {
    if (typeof response !== 'object' || response === null) {
      return [];
    }

    const byStatus = (response as Record<string, unknown>)['byStatus'];
    if (typeof byStatus !== 'object' || byStatus === null || Array.isArray(byStatus)) {
      return [];
    }

    return Object.entries(byStatus as Record<string, unknown>)
      .map(([status, value]) => ({
        status,
        count: Number(value)
      }))
      .filter(item => Number.isFinite(item.count));
  }

  private normalizeOrganizationRows(response: unknown): OrganizationReportRow[] {
    if (!response) {
      return [];
    }

    const list = Array.isArray(response)
      ? response
      : typeof response === 'object'
        ? (
            (response as Record<string, unknown>)['organizations'] ??
            (response as Record<string, unknown>)['content'] ??
            (response as Record<string, unknown>)['data']
          )
        : null;

    if (!Array.isArray(list)) {
      return [];
    }

    return list
      .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
      .map(row => ({
        name: String(row['organizationName'] ?? row['name'] ?? 'Organization'),
        type: String(row['organizationType'] ?? row['type'] ?? 'PARTNER'),
        orders: Number(row['orders'] ?? row['orderCount'] ?? row['totalOrders'] ?? 0) || 0,
        revenue: Number(row['revenue'] ?? row['totalRevenue'] ?? row['amount'] ?? 0) || 0
      }))
      .slice(0, 6);
  }

  private findSeriesRows(
    response: unknown,
    seriesKeys: string[],
    depth = 0
  ): unknown[] {
    if (Array.isArray(response)) {
      return response;
    }

    if (typeof response !== 'object' || response === null || depth > 3) {
      throw new TypeError('Expected report data to contain a list of records.');
    }

    const record = response as Record<string, unknown>;
    const keys = [
      ...seriesKeys,
      'content',
      'items',
      'records',
      'results',
      'data'
    ];

    for (const key of keys) {
      if (Array.isArray(record[key])) {
        return record[key];
      }
    }

    for (const key of keys) {
      const nested = record[key];
      if (
        typeof nested === 'object' &&
        nested !== null &&
        keys.some(nestedKey =>
          (nested as Record<string, unknown>)[nestedKey] !== undefined
        )
      ) {
        return this.findSeriesRows(nested, seriesKeys, depth + 1);
      }
    }

    if (
      typeof record['month'] === 'string' ||
      typeof record['period'] === 'string' ||
      typeof record['label'] === 'string'
    ) {
      return [record];
    }

    throw new TypeError('Expected report data to contain a list of records.');
  }

  changePeriod(): void {
    this.loadReports();
  }

  applyReportResponse(response: any, inventoryResponse: any = null): void {
    this.totalRevenue = Number(response?.totalRevenue ?? 0);
    this.totalOrders = Number(response?.totalOrders ?? 0);
    this.totalPayments = Number(response?.totalPayments ?? 0);
    this.confirmedPayments = Number(response?.confirmedPayments ?? 0);
    this.totalDeliveries = Number(response?.totalDeliveries ?? 0);
    this.completedDeliveries = Number(response?.completedDeliveries ?? 0);
    this.totalCustomers = Number(response?.totalCustomers ?? 0);
    this.totalOrganizations = Number(response?.totalOrganizations ?? 0);

    this.revenueChange = Number(response?.revenueChange ?? 0) || 0;
    this.ordersChange = Number(response?.ordersChange ?? 0) || 0;
    this.paymentsChange = Number(response?.paymentsChange ?? 0) || 0;
    this.deliveriesChange = Number(response?.deliveriesChange ?? 0) || 0;

    const inventorySources = [
      inventoryResponse,
      inventoryResponse?.data,
      inventoryResponse?.summary,
      inventoryResponse?.inventory,
      response
    ].filter(source =>
      typeof source === 'object' && source !== null
    );

    const readInventoryNumber = (keys: string[]): number => {
      for (const source of inventorySources) {
        for (const key of keys) {
          const value = (source as Record<string, unknown>)[key];
          if (value !== undefined && value !== null && value !== '') {
            const numericValue = Number(value);
            if (Number.isFinite(numericValue)) {
              return numericValue;
            }
          }
        }
      }
      return 0;
    };

    this.inventorySummary = {
      totalProducts: readInventoryNumber([
        'totalProducts',
        'totalStockItems',
        'stockItems',
        'stockItemCount',
        'inventoryItems',
        'productCount'
      ]),
      totalUnits: readInventoryNumber([
        'totalUnits',
        'totalQuantity',
        'totalQuantityOnHand',
        'quantityOnHand',
        'totalStockUnits',
        'units'
      ]),
      lowStock: readInventoryNumber([
        'lowStock',
        'lowStockItems',
        'lowStockProducts',
        'lowStockCount'
      ]),
      outOfStock: readInventoryNumber([
        'outOfStock',
        'outOfStockItems',
        'outOfStockProducts',
        'outOfStockCount'
      ]),
      inventoryValue: readInventoryNumber([
        'inventoryValue',
        'totalInventoryValue',
        'stockValue',
        'value'
      ])
    };
  }

  getAverageOrderValue(): number {
    return this.totalOrders > 0
      ? this.totalRevenue / this.totalOrders
      : 0;
  }

  getDeliverySuccessRate(): number {
    return this.totalDeliveries > 0
      ? (this.completedDeliveries / this.totalDeliveries) * 100
      : 0;
  }

  getPaymentSuccessRate(): number {
    return this.totalPayments > 0
      ? (this.confirmedPayments / this.totalPayments) * 100
      : 0;
  }

  getMaximumRevenue(): number {
    return Math.max(0, ...this.revenueData.map(item => item.revenue));
  }

  getMaximumOrders(): number {
    return Math.max(0, ...this.orderData.map(item => item.orders));
  }

  getRevenueBarHeight(revenue: number): number {
    const maximum = this.getMaximumRevenue();
    return maximum > 0 ? (revenue / maximum) * 100 : 0;
  }

  getOrderBarHeight(orders: number): number {
    const maximum = this.getMaximumOrders();
    return maximum > 0 ? (orders / maximum) * 100 : 0;
  }

  getPaymentPercentage(count: number): number {
    const total = this.paymentStatusData.reduce(
      (sum, item) => sum + item.count,
      0
    );
    return total > 0 ? (count / total) * 100 : 0;
  }

  getDeliveryPercentage(count: number): number {
    const total = this.deliveryStatusData.reduce(
      (sum, item) => sum + item.count,
      0
    );
    return total > 0 ? (count / total) * 100 : 0;
  }

  getPeriodLabel(): string {
    switch (this.selectedPeriod) {
      case '7_DAYS': return 'Last 7 days';
      case '30_DAYS': return 'Last 30 days';
      case '3_MONTHS': return 'Last 3 months';
      case '6_MONTHS': return 'Last 6 months';
      case '12_MONTHS': return 'Last 12 months';
      default: return 'Last 12 months';
    }
  }

  getPaymentStatusClass(status: string): string {
    return status.toLowerCase().replace(/_/g, '-');
  }

  getDeliveryStatusClass(status: string): string {
    return status.toLowerCase().replace(/\s+/g, '-');
  }

  private syncChartTheme(isDark: boolean): void {
    this.revenueChartOptions = this.buildLineOptions(isDark);
    this.orderChartOptions = this.buildBarOptions(isDark);
    this.charts?.forEach(chart => chart.update());
    this.cdr.markForCheck();
  }

  private buildLineOptions(isDark: boolean): ChartConfiguration<'line'>['options'] {
    const tickColor = isDark ? '#94a3b8' : '#64748b';
    const legendColor = isDark ? '#cbd5e1' : '#334155';
    const gridColor = isDark
      ? 'rgba(148, 163, 184, 0.12)'
      : 'rgba(148, 163, 184, 0.18)';

    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { color: legendColor }
        }
      },
      scales: {
        x: {
          ticks: { color: tickColor },
          grid: { color: gridColor }
        },
        y: {
          beginAtZero: true,
          ticks: { color: tickColor },
          grid: { color: gridColor }
        }
      }
    };
  }

  private buildBarOptions(isDark: boolean): ChartConfiguration<'bar'>['options'] {
    const tickColor = isDark ? '#94a3b8' : '#64748b';
    const legendColor = isDark ? '#cbd5e1' : '#334155';
    const gridColor = isDark
      ? 'rgba(148, 163, 184, 0.12)'
      : 'rgba(148, 163, 184, 0.18)';

    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { color: legendColor }
        }
      },
      scales: {
        x: {
          ticks: { color: tickColor },
          grid: { display: false }
        },
        y: {
          beginAtZero: true,
          ticks: { color: tickColor, precision: 0 },
          grid: { color: gridColor }
        }
      }
    };
  }
}

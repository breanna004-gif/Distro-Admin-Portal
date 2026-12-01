import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  ViewChild,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BaseChartDirective } from 'ng2-charts';
import {
  Chart,
  ChartConfiguration,
  ChartData,
  registerables
} from 'chart.js';
import {
  Observable,
  catchError,
  finalize,
  forkJoin,
  map,
  of
} from 'rxjs';

import { AuthService } from '../../services/auth';
import {
  AdminDashboardResponse,
  AdminDashboardService
} from '../../services/admin-dashboard';
import { InventoryItem, InventoryService } from '../../services/inventory';
import {
  Organization,
  OrganizationService
} from '../../services/organization';
import { UsersService } from '../../services/users';
import { ProductService, ProductStats } from '../../services/product';
import { TripManagementService } from '../../services/trip-management.service';
import { OrdersService } from '../../services/orders';
import { FleetManagementService } from '../../services/fleet-management.service';
import { DriverManagementService } from '../../services/driver-management.service';
import { ReportsService } from '../../services/reports';
import { ThemeService } from '../../services/theme';
import { Order } from '../../models/order.model';
import { Vehicle } from '../../models/vehicle.model';
import { Trip } from '../../models/trip.model';
import { Driver } from '../../models/driver.model';
import { MediaThumb } from '../../shared/components/media-thumb/media-thumb';

Chart.register(...registerables);

interface DashboardMetrics {
  dashboard: AdminDashboardResponse | null;
  manufacturers: Organization[] | null;
  distributors: Organization[] | null;
  totalStockUnits: number | null;
  totalUsers: number | null;
  productCount: number | null;
  tripCount: number | null;
  trips: Trip[] | null;
  orders: Order[] | null;
  vehicles: Vehicle[] | null;
  drivers: Driver[] | null;
  productStats: ProductStats | null;
  lowStockItems: InventoryItem[] | null;
  revenueReport: unknown;
  orderReport: unknown;
}

interface TrendPoint {
  label: string;
  orders: number;
  revenue: number;
}

interface FleetBreakdownSegment {
  label: string;
  count: number;
  color: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BaseChartDirective, MediaThumb],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})
export class Dashboard implements OnInit {
  private changeDetectorRef = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private readonly authService = inject(AuthService);
  private readonly adminDashboardService = inject(AdminDashboardService);
  private readonly inventoryService = inject(InventoryService);
  private readonly organizationService = inject(OrganizationService);
  private readonly usersService = inject(UsersService);
  private readonly productService = inject(ProductService);
  private readonly tripManagementService = inject(TripManagementService);
  private readonly ordersService = inject(OrdersService, { optional: true });
  private readonly fleetService = inject(FleetManagementService, { optional: true });
  private readonly driverService = inject(DriverManagementService, { optional: true });
  private readonly reportsService = inject(ReportsService, { optional: true });
  private readonly themeService = inject(ThemeService, { optional: true });

  @ViewChild(BaseChartDirective) chart?: BaseChartDirective;

  currentDate = '';
  currentTime = '';

  totalUsers: number | null = null;
  totalManufacturers = 0;
  totalDistributors = 0;
  totalProducts = 0;
  totalStockUnits: number | null = null;
  totalOrders = 0;
  pendingOrders = 0;
  totalPayments = 0;
  totalTrips = 0;
  lowStockProducts = 0;

  pendingProductsCount = 0;
  pendingDriversCount = 0;
  activeTripsCount = 0;

  recentOrders: Order[] = [];
  lowStockItems: InventoryItem[] = [];
  vehicles: Vehicle[] = [];
  fleetSegments: FleetBreakdownSegment[] = [];
  fleetTotal = 0;
  usingOrderFallbackDonut = false;

  selectedPeriod: '30_DAYS' | '6_MONTHS' | '12_MONTHS' = '6_MONTHS';
  chartMetric: 'orders' | 'revenue' = 'orders';
  trendPoints: TrendPoint[] = [];

  trendChartType: 'bar' = 'bar';
  trendChartData: ChartData<'bar'> = {
    labels: [],
    datasets: []
  };
  trendChartOptions: ChartConfiguration<'bar'>['options'] = this.buildChartOptions(false);

  loading = false;
  errorMessage = '';

  private failedMetrics: string[] = [];

  ngOnInit(): void {
    this.updateDateTime();
    this.syncChartTheme(this.themeService?.isDarkMode() ?? false);

    this.themeService?.isDark$
      ?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(isDark => {
        this.syncChartTheme(isDark);
      });

    this.loadDashboard();
  }

  loadDashboard(): void {
    this.loading = true;
    this.errorMessage = '';
    this.failedMetrics = [];

    if (!this.authService.getToken()) {
      this.loading = false;
      this.errorMessage = 'Your session has expired. Please log in again.';
      return;
    }

    const orders$: Observable<Order[] | null> = this.ordersService
      ? this.ordersService.getOrders(0, 12).pipe(
          map(page =>
            (page.content ?? []).map(order => this.ordersService!.mapOrder(order))
          ),
          catchError(() => of(null))
        )
      : of(null);

    const vehicles$: Observable<Vehicle[] | null> = this.fleetService
      ? this.fleetService.getVehicles().pipe(catchError(() => of(null)))
      : of(null);

    const drivers$: Observable<Driver[] | null> = this.driverService
      ? this.driverService.getDrivers().pipe(catchError(() => of(null)))
      : of(null);

    const productStats$: Observable<ProductStats | null> =
      typeof this.productService.getProductStats === 'function'
        ? this.productService.getProductStats().pipe(catchError(() => of(null)))
        : of(null);

    const lowStockItems$: Observable<InventoryItem[] | null> =
      typeof this.inventoryService.getInventory === 'function'
        ? this.inventoryService.getInventory(0, 50).pipe(
            map(page =>
              (page.content ?? [])
                .filter(
                  item =>
                    item.status === 'LOW_STOCK' ||
                    item.status === 'OUT_OF_STOCK'
                )
                .sort(
                  (a, b) =>
                    (a.availableQuantity ?? a.quantity) -
                    (b.availableQuantity ?? b.quantity)
                )
                .slice(0, 4)
            ),
            catchError(() => of(null))
          )
        : of(null);

    const revenueReport$: Observable<unknown> = this.reportsService
      ? this.reportsService
          .getRevenueReport(this.selectedPeriod)
          .pipe(catchError(() => of(null)))
      : of(null);

    const orderReport$: Observable<unknown> = this.reportsService
      ? this.reportsService
          .getOrderReport(this.selectedPeriod)
          .pipe(catchError(() => of(null)))
      : of(null);

    const trips$ = this.withFallback(
      'trips',
      this.tripManagementService.getTrips()
    );

    forkJoin({
      dashboard: this.withFallback(
        'overview',
        this.adminDashboardService.getDashboard()
      ),
      manufacturers: this.withFallback(
        'manufacturers',
        this.organizationService.getManufacturers()
      ),
      distributors: this.withFallback(
        'distributors',
        this.organizationService.getDistributors()
      ),
      totalStockUnits: this.withFallback(
        'stock quantities',
        this.inventoryService.getTotalStockUnits()
      ),
      totalUsers: this.withFallback(
        'users',
        this.usersService.getUserCount()
      ),
      productCount: this.withFallback(
        'product catalog',
        this.productService
          .getProducts(0, 1)
          .pipe(map(response => response.totalElements))
      ),
      tripCount: trips$.pipe(map(trips => (trips ? trips.length : null))),
      trips: trips$,
      orders: orders$,
      vehicles: vehicles$,
      drivers: drivers$,
      productStats: productStats$,
      lowStockItems: lowStockItems$,
      revenueReport: revenueReport$,
      orderReport: orderReport$
    })
      .pipe(
        finalize(() => {
          this.loading = false;
          this.changeDetectorRef.markForCheck();
        })
      )
      .subscribe({
        next: (metrics: DashboardMetrics) => {
          this.updateMetrics(metrics);
          this.updateDateTime();
          this.changeDetectorRef.markForCheck();

          const dashboardFailures = this.failedMetrics.filter(
            metric =>
              metric !== 'stock quantities' &&
              (metric !== 'trips' || metrics.dashboard?.totalTrips == null)
          );

          if (dashboardFailures.length > 0) {
            this.errorMessage =
              `Some overview metrics could not be loaded: ${dashboardFailures.join(', ')}.`;
          }
        },

        error: (error: unknown) => {
          console.error('Failed to load dashboard metrics:', error);
          this.errorMessage = 'Unable to load dashboard data.';
        }
      });
  }

  onPeriodChange(): void {
    this.loadDashboard();
  }

  setChartMetric(metric: 'orders' | 'revenue'): void {
    if (this.chartMetric === metric) {
      return;
    }
    this.chartMetric = metric;
    this.refreshTrendChart();
  }

  getOrderBarHeight(value: number): number {
    const maximum = Math.max(this.totalOrders, this.pendingOrders);
    return maximum === 0 ? 0 : (value / maximum) * 100;
  }

  getActivityGradient(): string {
    const total = this.fleetSegments.reduce(
      (sum, segment) => sum + segment.count,
      0
    );

    if (total === 0) {
      return 'conic-gradient(var(--border) 0deg 360deg)';
    }

    let currentDegree = 0;
    const segments = this.fleetSegments.map(segment => {
      const nextDegree = currentDegree + (segment.count / total) * 360;
      const slice = `${segment.color} ${currentDegree}deg ${nextDegree}deg`;
      currentDegree = nextDegree;
      return slice;
    });

    return `conic-gradient(${segments.join(', ')})`;
  }

  orderPreviewImage(order: Order): string | null {
    const withImage = order.items?.find(item => !!item.imageUrl?.trim());
    return withImage?.imageUrl ?? null;
  }

  formatStatus(status?: string | null): string {
    if (!status) {
      return 'Pending';
    }
    return status
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, letter => letter.toUpperCase());
  }

  orderStatusTone(status?: string | null): 'delivered' | 'transit' | 'processing' | 'danger' {
    switch (status) {
      case 'DELIVERED':
        return 'delivered';
      case 'IN_TRANSIT':
      case 'SHIPPED':
      case 'CONFIRMED':
        return 'transit';
      case 'CANCELLED':
      case 'FAILED':
      case 'REFUNDED':
        return 'danger';
      default:
        return 'processing';
    }
  }

  private withFallback<T>(
    metric: string,
    request: Observable<T>
  ): Observable<T | null> {
    return request.pipe(
      catchError((error: unknown) => {
        console.error(`Failed to load dashboard ${metric}:`, error);
        this.failedMetrics.push(metric);
        return of(null);
      })
    );
  }

  private updateMetrics(metrics: DashboardMetrics): void {
    this.totalUsers = metrics.totalUsers ?? metrics.dashboard?.totalUsers ?? null;
    this.totalManufacturers = metrics.manufacturers?.length ?? 0;
    this.totalDistributors = metrics.distributors?.length ?? 0;

    this.totalProducts =
      (metrics.dashboard?.totalProducts ?? 0) > 0
        ? metrics.dashboard!.totalProducts
        : (metrics.productCount ?? 0);

    this.totalOrders = metrics.dashboard?.totalOrders ?? 0;
    this.pendingOrders = metrics.dashboard?.pendingOrders ?? 0;
    this.totalPayments = metrics.dashboard?.totalPayments ?? 0;

    this.totalTrips = Math.max(
      metrics.dashboard?.totalTrips ?? 0,
      metrics.tripCount ?? 0
    );

    this.lowStockProducts = metrics.dashboard?.lowStockProducts ?? 0;
    this.totalStockUnits = metrics.totalStockUnits;

    this.pendingProductsCount = metrics.productStats?.pendingProducts ?? 0;
    this.pendingDriversCount = (metrics.drivers ?? []).filter(
      driver => driver.status === 'PENDING'
    ).length;

    const trips = metrics.trips ?? [];
    this.activeTripsCount = trips.filter(
      trip => trip.status === 'DISPATCHED' || trip.status === 'IN_TRANSIT'
    ).length;

    const orders = metrics.orders ?? [];
    this.recentOrders = orders.slice(0, 5);
    this.lowStockItems = metrics.lowStockItems ?? [];
    this.vehicles = metrics.vehicles ?? [];

    this.buildFleetDonut();
    this.trendPoints = this.buildTrendPoints(
      metrics.orderReport,
      metrics.revenueReport,
      orders
    );
    this.refreshTrendChart();
  }

  private buildFleetDonut(): void {
    if (this.vehicles.length > 0) {
      this.usingOrderFallbackDonut = false;
      this.fleetTotal = this.vehicles.length;

      const available = this.vehicles.filter(v => v.status === 'AVAILABLE').length;
      const assigned = this.vehicles.filter(v => v.status === 'ASSIGNED').length;
      const inTransit = this.vehicles.filter(v => v.status === 'IN_TRANSIT').length;
      const unavailable = this.vehicles.filter(
        v => v.status === 'MAINTENANCE' || v.status === 'INACTIVE'
      ).length;

      this.fleetSegments = [
        { label: 'Available', count: available, color: '#22c55e' },
        { label: 'Assigned', count: assigned, color: '#3b82f6' },
        { label: 'In Transit', count: inTransit, color: '#8b5cf6' },
        { label: 'Maintenance / Off', count: unavailable, color: '#f59e0b' }
      ];
      return;
    }

    this.usingOrderFallbackDonut = true;
    const activeOrders = Math.max(0, this.totalOrders - this.pendingOrders);
    this.fleetTotal = this.totalOrders;
    this.fleetSegments = [
      { label: 'Processed / Active', count: activeOrders, color: '#3b82f6' },
      { label: 'Pending Orders', count: this.pendingOrders, color: '#f59e0b' },
      { label: 'Payments', count: this.totalPayments, color: '#22c55e' },
      { label: 'Trips', count: this.totalTrips, color: '#8b5cf6' }
    ];
  }

  private buildTrendPoints(
    orderReport: unknown,
    revenueReport: unknown,
    recentOrders: Order[]
  ): TrendPoint[] {
    const orderRows = this.extractReportSeries(orderReport, ['orders', 'count', 'totalOrders', 'value']);
    const revenueRows = this.extractReportSeries(revenueReport, ['revenue', 'amount', 'totalRevenue', 'value']);

    if (orderRows.length > 1 || revenueRows.length > 1) {
      const merged = new Map<string, TrendPoint>();
      for (const row of orderRows) {
        merged.set(row.label, {
          label: row.label,
          orders: row.value,
          revenue: 0
        });
      }
      for (const row of revenueRows) {
        const existing = merged.get(row.label) ?? {
          label: row.label,
          orders: 0,
          revenue: 0
        };
        existing.revenue = row.value;
        merged.set(row.label, existing);
      }
      return Array.from(merged.values()).slice(-8);
    }

    if (recentOrders.length > 0) {
      const buckets = new Map<string, TrendPoint>();
      const ordered = [...recentOrders].reverse();
      for (const order of ordered) {
        const label = this.shortDateLabel(order.orderDate);
        const entry = buckets.get(label) ?? { label, orders: 0, revenue: 0 };
        entry.orders += 1;
        entry.revenue += Number(order.totalAmount ?? 0);
        buckets.set(label, entry);
      }
      if (buckets.size > 1) {
        return Array.from(buckets.values()).slice(-8);
      }
    }

    const active = Math.max(0, this.totalOrders - this.pendingOrders);
    return [
      { label: 'Total Orders', orders: this.totalOrders, revenue: 0 },
      { label: 'Active', orders: active, revenue: 0 },
      { label: 'Pending', orders: this.pendingOrders, revenue: 0 },
      { label: 'Payments', orders: this.totalPayments, revenue: 0 },
      { label: 'Trips', orders: this.totalTrips, revenue: 0 }
    ];
  }

  private extractReportSeries(
    response: unknown,
    valueKeys: string[]
  ): Array<{ label: string; value: number }> {
    if (!response || typeof response !== 'object') {
      return [];
    }

    const candidates = Array.isArray(response)
      ? response
      : this.findArrayInObject(response as Record<string, unknown>);

    if (!candidates?.length) {
      return [];
    }

    return candidates
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((record, index) => {
        const label = String(
          record['month'] ?? record['period'] ?? record['label'] ?? record['date'] ?? `P${index + 1}`
        );
        const rawValue = valueKeys
          .map(key => record[key])
          .find(val => val !== undefined && val !== null && val !== '');
        const value = Number(rawValue ?? 0);
        return { label, value: Number.isFinite(value) ? value : 0 };
      });
  }

  private findArrayInObject(record: Record<string, unknown>): unknown[] | null {
    for (const key of ['orders', 'monthlyOrders', 'orderData', 'revenue', 'monthlyRevenue', 'revenueData', 'data', 'content', 'items']) {
      const value = record[key];
      if (Array.isArray(value)) {
        return value;
      }
      if (value && typeof value === 'object') {
        const nested = this.findArrayInObject(value as Record<string, unknown>);
        if (nested) {
          return nested;
        }
      }
    }
    return null;
  }

  private shortDateLabel(rawDate?: string): string {
    if (!rawDate) {
      return 'Recent';
    }
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) {
      return rawDate.slice(0, 10);
    }
    return new Intl.DateTimeFormat('en-KE', {
      day: 'numeric',
      month: 'short'
    }).format(parsed);
  }

  private refreshTrendChart(): void {
    const isRevenue = this.chartMetric === 'revenue';
    const labels = this.trendPoints.map(point => point.label);
    const values = this.trendPoints.map(point =>
      isRevenue ? point.revenue : point.orders
    );

    this.trendChartData = {
      labels,
      datasets: [
        {
          label: isRevenue ? 'Revenue (KES)' : 'Orders',
          data: values,
          backgroundColor: isRevenue
            ? 'rgba(16, 185, 129, 0.8)'
            : 'rgba(59, 130, 246, 0.85)',
          hoverBackgroundColor: isRevenue ? '#10b981' : '#3b82f6',
          borderRadius: 7,
          maxBarThickness: 38
        }
      ]
    };

    this.chart?.update();
    this.changeDetectorRef.markForCheck();
  }

  private syncChartTheme(isDark: boolean): void {
    this.trendChartOptions = this.buildChartOptions(isDark);
    this.chart?.update();
    this.changeDetectorRef.markForCheck();
  }

  private buildChartOptions(isDark: boolean): ChartConfiguration<'bar'>['options'] {
    const tickColor = isDark ? '#94a3b8' : '#64748b';
    const gridColor = isDark
      ? 'rgba(148, 163, 184, 0.12)'
      : 'rgba(148, 163, 184, 0.18)';
    const tooltipBg = isDark ? '#0f172a' : '#172033';

    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: '#f8fafc',
          bodyColor: '#e2e8f0',
          padding: 10,
          cornerRadius: 8
        }
      },
      scales: {
        x: {
          ticks: {
            color: tickColor,
            font: { size: 11 }
          },
          grid: {
            display: false
          }
        },
        y: {
          beginAtZero: true,
          ticks: {
            color: tickColor,
            precision: 0,
            font: { size: 11 }
          },
          grid: {
            color: gridColor
          }
        }
      }
    };
  }

  private updateDateTime(): void {
    const now = new Date();

    this.currentDate = new Intl.DateTimeFormat('en-KE', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(now);

    this.currentTime = new Intl.DateTimeFormat('en-KE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(now);
  }
}

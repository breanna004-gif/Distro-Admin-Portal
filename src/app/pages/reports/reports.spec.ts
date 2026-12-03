import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';
import { vi } from 'vitest';

import { ReportsService } from '../../services/reports';
import { ThemeService } from '../../services/theme';
import { Reports } from './reports';

describe('Reports', () => {
  let component: Reports;
  let fixture: ComponentFixture<Reports>;
  let getReportOverview: ReturnType<typeof vi.fn>;
  let getRevenueReport: ReturnType<typeof vi.fn>;
  let getOrderReport: ReturnType<typeof vi.fn>;
  let getInventoryReport: ReturnType<typeof vi.fn>;
  let getDeliveryReport: ReturnType<typeof vi.fn>;
  let getOrganizationAnalytics: ReturnType<typeof vi.fn>;
  let isDarkSubject: BehaviorSubject<boolean>;

  beforeEach(async () => {
    isDarkSubject = new BehaviorSubject<boolean>(true);
    getReportOverview = vi.fn(() => of({ totalRevenue: 0 }));
    getRevenueReport = vi.fn(() => of([]));
    getOrderReport = vi.fn(() => of([]));
    getDeliveryReport = vi.fn(() => of({ byStatus: { DELIVERED: 4, IN_TRANSIT: 2 } }));
    getOrganizationAnalytics = vi.fn(() => of([
      { organizationName: 'Northwind Mills', organizationType: 'MANUFACTURER', orders: 12, revenue: 45000 }
    ]));
    getInventoryReport = vi.fn(() => of({
      totalProducts: 5,
      totalUnits: 120,
      lowStockItems: 2,
      outOfStockItems: 1,
      inventoryValue: 50000
    }));

    await TestBed.configureTestingModule({
      imports: [Reports],
      providers: [
        {
          provide: ReportsService,
          useValue: {
            getReportOverview,
            getRevenueReport,
            getOrderReport,
            getInventoryReport,
            getDeliveryReport,
            getOrganizationAnalytics
          }
        },
        {
          provide: ThemeService,
          useValue: {
            isDarkMode: () => isDarkSubject.value,
            isDark$: isDarkSubject.asObservable()
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Reports);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('normalizes paged and nested report responses before updating charts', () => {
    getRevenueReport.mockReturnValue(of({
      content: [{ month: 'October', revenue: '1250' }]
    }));
    getOrderReport.mockReturnValue(of({
      data: [{ period: 'October', count: '12' }]
    }));

    component.loadReports();

    expect(component.revenueChartData.labels).toEqual(['October']);
    expect(component.revenueChartData.datasets[0].data).toEqual([1250]);
    expect(component.orderChartData.labels).toEqual(['October']);
    expect(component.orderChartData.datasets[0].data).toEqual([12]);
    expect(component.errorMessage).toBe('');
  });

  it('loads inventory values from the inventory report endpoint', () => {
    component.loadReports();

    expect(getInventoryReport).toHaveBeenCalled();
    expect(component.inventorySummary).toEqual({
      totalProducts: 5,
      totalUnits: 120,
      lowStock: 2,
      outOfStock: 1,
      inventoryValue: 50000
    });
  });

  it('shows a report error instead of throwing on an unsupported response shape', () => {
    getRevenueReport.mockReturnValue(of({
      report: 'revenue',
      organizations: 4
    }));

    expect(() => component.loadReports()).not.toThrow();
    expect(component.errorMessage).toContain('unsupported format');
    expect(component.revenueData).toEqual([]);
  });

  it('uses the aggregate report response returned by the revenue and orders APIs', () => {
    getRevenueReport.mockReturnValue(of({
      report: 'revenue',
      organizations: 4,
      users: 7,
      orders: 0,
      payments: 0,
      trips: 0,
      stockItems: 0,
      lowStockItems: 0,
      amount: 0,
      byStatus: {
        INITIATING: 0,
        PENDING: 0,
        CONFIRMED: 0,
        FAILED: 0,
        REVERSED: 0,
        RECONCILED: 0
      }
    }));
    getOrderReport.mockReturnValue(of({
      report: 'orders',
      organizations: 4,
      users: 7,
      orders: 0,
      payments: 0,
      trips: 0,
      stockItems: 0,
      lowStockItems: 0,
      amount: 0,
      byStatus: {
        PENDING: 0,
        CONFIRMED: 0,
        PROCESSING: 0
      }
    }));

    component.loadReports();

    expect(component.revenueData).toEqual([{
      month: 'Last 12 months',
      revenue: 0
    }]);
    expect(component.orderData).toEqual([{
      month: 'Last 12 months',
      orders: 0
    }]);
    expect(component.paymentStatusData).toEqual([
      { status: 'INITIATING', count: 0 },
      { status: 'PENDING', count: 0 },
      { status: 'CONFIRMED', count: 0 },
      { status: 'FAILED', count: 0 },
      { status: 'REVERSED', count: 0 },
      { status: 'RECONCILED', count: 0 }
    ]);
    expect(component.errorMessage).toBe('');
  });

  it('loads delivery status breakdown, partner analytics, tabs, and theme sync', () => {
    component.loadReports();

    expect(component.deliveryStatusData).toEqual([
      { status: 'DELIVERED', count: 4 },
      { status: 'IN_TRANSIT', count: 2 }
    ]);
    expect(component.organizationBreakdown).toEqual([
      {
        name: 'Northwind Mills',
        type: 'MANUFACTURER',
        orders: 12,
        revenue: 45000
      }
    ]);

    component.setTab('FINANCIAL');
    expect(component.activeTab).toBe('FINANCIAL');

    isDarkSubject.next(false);
    expect((component.revenueChartOptions?.scales?.['x'] as any)?.ticks?.color).toBe('#64748b');
  });

  it('renders duplicate organization names without NG0955 tracking errors', () => {
    getOrganizationAnalytics.mockReturnValue(of([
      { organizationName: 'Simba Cement', organizationType: 'MANUFACTURER', orders: 5, revenue: 20000 },
      { organizationName: 'Simba Cement', organizationType: 'DISTRIBUTOR', orders: 2, revenue: 8000 }
    ]));

    component.loadReports();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component.organizationBreakdown.length).toBe(2);
  });
});

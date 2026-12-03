import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../services/auth';
import { AdminDashboardService } from '../../services/admin-dashboard';
import { InventoryService } from '../../services/inventory';
import { OrganizationService } from '../../services/organization';
import { UsersService } from '../../services/users';
import { ProductService } from '../../services/product';
import { TripManagementService } from '../../services/trip-management.service';
import { OrdersService } from '../../services/orders';
import { FleetManagementService } from '../../services/fleet-management.service';
import { DriverManagementService } from '../../services/driver-management.service';
import { ReportsService } from '../../services/reports';
import { ThemeService } from '../../services/theme';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let component: Dashboard;
  let getDashboard: ReturnType<typeof vi.fn>;
  let getTrips: ReturnType<typeof vi.fn>;
  let isDarkSubject: BehaviorSubject<boolean>;

  beforeEach(() => {
    isDarkSubject = new BehaviorSubject<boolean>(true);
    getDashboard = vi.fn(() => of({
      totalUsers: 2,
      totalProducts: 15,
      totalOrders: 30,
      pendingOrders: 5,
      totalPayments: 20,
      totalTrips: 8,
      lowStockProducts: 1
    }));
    getTrips = vi.fn(() => of([]));
    TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { getToken: () => 'token' } },
        { provide: AdminDashboardService, useValue: { getDashboard } },
        {
          provide: OrganizationService,
          useValue: {
            getManufacturers: () => of([{ id: 'm1' }]),
            getDistributors: () => of([{ id: 'd1' }, { id: 'd2' }])
          }
        },
        {
          provide: InventoryService,
          useValue: {
            getTotalStockUnits: () => of(17),
            getInventory: () => of({
              content: [
                {
                  id: 'inv-1',
                  productId: 'prod-1',
                  productName: 'Cement 50kg',
                  sku: 'CEM-50',
                  quantity: 5,
                  availableQuantity: 3,
                  reorderLevel: 10,
                  status: 'LOW_STOCK'
                }
              ],
              totalElements: 1,
              totalPages: 1,
              size: 50,
              number: 0
            })
          }
        },
        {
          provide: UsersService,
          useValue: {
            getUserCount: () => of(2)
          }
        },
        {
          provide: ProductService,
          useValue: {
            getProducts: () => of({
              content: [],
              totalElements: 15,
              totalPages: 1
            }),
            getProductStats: () => of({
              totalProducts: 15,
              activeProducts: 12,
              inactiveProducts: 1,
              pendingProducts: 2,
              categories: 3
            })
          }
        },
        {
          provide: TripManagementService,
          useValue: { getTrips }
        },
        {
          provide: OrdersService,
          useValue: {
            getOrders: () => of({
              content: [
                {
                  id: 'ord-1',
                  orderNumber: 'ORD-101',
                  customerName: 'Jane Doe',
                  totalAmount: 4500,
                  itemCount: 2,
                  status: 'CONFIRMED',
                  paymentStatus: 'PAID',
                  deliveryStatus: 'PENDING',
                  placedAt: '2026-11-30T10:00:00Z'
                }
              ],
              totalElements: 1,
              totalPages: 1,
              number: 0,
              size: 12
            }),
            mapOrder: (order: any) => ({
              ...order,
              orderDate: order.placedAt ?? ''
            })
          }
        },
        {
          provide: FleetManagementService,
          useValue: {
            getVehicles: () => of([
              { id: 'v1', status: 'AVAILABLE' },
              { id: 'v2', status: 'IN_TRANSIT' }
            ])
          }
        },
        {
          provide: DriverManagementService,
          useValue: {
            getDrivers: () => of([
              { id: 'drv-1', status: 'PENDING' },
              { id: 'drv-2', status: 'APPROVED' }
            ])
          }
        },
        {
          provide: ReportsService,
          useValue: {
            getRevenueReport: () => of([
              { month: 'Oct', revenue: 12000 },
              { month: 'Nov', revenue: 18500 }
            ]),
            getOrderReport: () => of([
              { month: 'Oct', orders: 10 },
              { month: 'Nov', orders: 16 }
            ])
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
    });

    component = TestBed.createComponent(Dashboard).componentInstance;
  });

  it('reflects live counts from the feature services', () => {
    component.loadDashboard();

    expect(component.totalUsers).toBe(2);
    expect(component.totalManufacturers).toBe(1);
    expect(component.totalDistributors).toBe(2);
    expect(component.totalProducts).toBe(15);
    expect(component.totalOrders).toBe(30);
    expect(component.pendingOrders).toBe(5);
    expect(component.totalPayments).toBe(20);
    expect(component.totalTrips).toBe(8);
    expect(component.lowStockProducts).toBe(1);
    expect(component.totalStockUnits).toBe(17);
    expect(component.loading).toBe(false);
    expect(component.errorMessage).toBe('');
  });

  it('keeps dashboard metrics when a directory endpoint fails', () => {
    vi.spyOn(
      TestBed.inject(OrganizationService),
      'getManufacturers'
    ).mockReturnValue(
      throwError(() => new Error('manufacturers unavailable'))
    );

    component.loadDashboard();

    expect(component.totalUsers).toBe(2);
    expect(component.totalOrders).toBe(30);
    expect(component.totalManufacturers).toBe(0);
    expect(component.totalDistributors).toBe(2);
    expect(component.errorMessage).toContain('manufacturers');
    expect(component.loading).toBe(false);
  });

  it('shows stock as unavailable without the overview warning when stock loading fails', () => {
    vi.spyOn(
      TestBed.inject(InventoryService),
      'getTotalStockUnits'
    ).mockReturnValue(
      throwError(() => new Error('stock unavailable'))
    );

    component.loadDashboard();

    expect(component.totalStockUnits).toBeNull();
    expect(component.errorMessage).toBe('');
    expect(component.loading).toBe(false);
  });

  it('shows an error when the aggregate dashboard endpoint fails', () => {
    getDashboard.mockReturnValue(
      throwError(() => new Error('overview unavailable'))
    );

    component.loadDashboard();

    expect(component.totalUsers).toBe(2);
    expect(component.errorMessage).toContain('overview');
    expect(component.loading).toBe(false);
  });

  it('uses the overview user count when the users endpoint fails', () => {
    vi.spyOn(
      TestBed.inject(UsersService),
      'getUserCount'
    ).mockReturnValue(
      throwError(() => new Error('users unavailable'))
    );

    component.loadDashboard();

    expect(component.totalUsers).toBe(2);
    expect(component.errorMessage).toContain('users');
  });

  it('falls back to the product catalog count when the overview count is missing or stale', () => {
    getDashboard.mockReturnValue(
      of({
        totalUsers: 2,
        totalProducts: 0,
        totalOrders: 30,
        pendingOrders: 5,
        totalPayments: 20,
        totalTrips: 8,
        lowStockProducts: 1
      })
    );

    component.loadDashboard();

    expect(component.totalProducts).toBe(15);
  });

  it('uses the trip records when the overview reports zero trips', () => {
    getDashboard.mockReturnValue(
      of({
        totalUsers: 2,
        totalProducts: 15,
        totalOrders: 30,
        pendingOrders: 5,
        totalPayments: 20,
        totalTrips: 0,
        lowStockProducts: 1
      })
    );
    getTrips.mockReturnValue(
      of([{ id: 'trip-1' }, { id: 'trip-2' }])
    );

    component.loadDashboard();

    expect(component.totalTrips).toBe(2);
  });

  it('does not show a false zero when both user count sources fail', () => {
    getDashboard.mockReturnValue(
      throwError(() => new Error('overview unavailable'))
    );
    vi.spyOn(
      TestBed.inject(UsersService),
      'getUserCount'
    ).mockReturnValue(
      throwError(() => new Error('users unavailable'))
    );

    component.loadDashboard();

    expect(component.totalUsers).toBeNull();
    expect(component.errorMessage).toContain('users');
  });

  it('populates fleet status, recent orders, low stock items, and chart trends', () => {
    component.ngOnInit();

    expect(component.fleetTotal).toBe(2);
    expect(component.usingOrderFallbackDonut).toBe(false);
    expect(component.recentOrders.length).toBe(1);
    expect(component.lowStockItems.length).toBe(1);
    expect(component.pendingProductsCount).toBe(2);
    expect(component.pendingDriversCount).toBe(1);
    expect(component.trendChartData.labels).toEqual(['Oct', 'Nov']);
    expect(component.trendChartData.datasets[0].data).toEqual([10, 16]);

    component.setChartMetric('revenue');
    expect(component.trendChartData.datasets[0].data).toEqual([12000, 18500]);

    isDarkSubject.next(false);
    expect((component.trendChartOptions?.scales?.['x'] as any)?.ticks?.color).toBe('#64748b');
  });
});

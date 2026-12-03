import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { OrdersService } from '../../services/orders';
import { DriverManagementService } from '../../services/driver-management.service';
import { FleetManagementService } from '../../services/fleet-management.service';
import { Orders } from './orders';

describe('Orders', () => {
  let component: Orders;
  let fixture: ComponentFixture<Orders>;
  let getOrders: ReturnType<typeof vi.fn>;
  let getOrderStats: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    getOrders = vi.fn(() => of({
      content: [
        {
          id: 'ord-1',
          orderNumber: 'ORD-001',
          customerName: 'Alice',
          totalAmount: 2500,
          itemCount: 2,
          status: 'PENDING',
          paymentStatus: 'PENDING',
          deliveryStatus: 'PENDING',
          placedAt: '2026-12-01T08:00:00Z'
        },
        {
          id: 'ord-2',
          orderNumber: 'ORD-002',
          customerName: 'Bob',
          totalAmount: 4000,
          itemCount: 1,
          status: 'PROCESSING',
          paymentStatus: 'PAID',
          deliveryStatus: 'ASSIGNED',
          placedAt: '2026-12-01T09:00:00Z'
        }
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 20
    }));

    getOrderStats = vi.fn(() => of({
      totalOrders: 2,
      activeOrders: 2,
      pendingOrders: 1,
      totalOrderValue: 6500
    }));

    await TestBed.configureTestingModule({
      imports: [Orders],
      providers: [
        {
          provide: OrdersService,
          useValue: {
            getOrders,
            getOrderStats,
            mapOrder: (order: any) => ({
              ...order,
              orderDate: order.placedAt ?? ''
            })
          }
        },
        {
          provide: DriverManagementService,
          useValue: { getDrivers: () => of([]) }
        },
        {
          provide: FleetManagementService,
          useValue: { getVehicles: () => of([]) }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Orders);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('populates KPI cards from loaded orders when /stats fails or returns zeros', () => {
    getOrderStats.mockReturnValue(throwError(() => new Error('stats 404')));

    component.loadOrders();
    component.loadOrderStats();

    expect(component.totalOrders).toBe(2);
    expect(component.pendingOrders).toBe(1);
    expect(component.activeOrders).toBe(2);
    expect(component.totalOrderValue).toBe(6500);

    getOrderStats.mockReturnValue(of({
      totalOrders: 0,
      activeOrders: 0,
      pendingOrders: 0,
      totalOrderValue: 0
    }));
    component.loadOrderStats();

    expect(component.totalOrders).toBe(2);
    expect(component.totalOrderValue).toBe(6500);
  });
});

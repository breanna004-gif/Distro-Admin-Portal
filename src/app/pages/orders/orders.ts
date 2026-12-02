import {
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject
} from '@angular/core';

import {
  DatePipe,
  DecimalPipe,
  NgClass
} from '@angular/common';

import { FormsModule } from '@angular/forms';

import {
  DemoDispatchResponse,
  OrdersService,
  OrderStatsResponse
} from '../../services/orders';

import { Order, OrderLine } from '../../models/order.model';
import { Driver } from '../../models/driver.model';
import { Vehicle } from '../../models/vehicle.model';
import { DriverManagementService } from '../../services/driver-management.service';
import { FleetManagementService } from '../../services/fleet-management.service';
import { ReportColumn, ReportRow } from '../../models/report.model';
import { ReportDownload } from '../../shared/components/report-download/report-download';
import { MediaThumb } from '../../shared/components/media-thumb/media-thumb';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [
    FormsModule,
    DatePipe,
    DecimalPipe,
    NgClass,
    ReportDownload,
    MediaThumb
  ],
  templateUrl: './orders.html',
  styleUrl: './orders.css'
})
export class Orders implements OnInit, OnDestroy {
  readonly reportColumns: ReportColumn[] = [
    { key: 'orderNumber', header: 'Order Number' },
    { key: 'customerName', header: 'Customer' },
    { key: 'customerEmail', header: 'Customer Email' },
    { key: 'organizationName', header: 'Organization' },
    { key: 'itemCount', header: 'Items' },
    { key: 'totalAmount', header: 'Total Amount' },
    { key: 'status', header: 'Order Status' },
    { key: 'paymentStatus', header: 'Payment Status' },
    { key: 'deliveryStatus', header: 'Delivery Status' },
    { key: 'orderDate', header: 'Order Date' }
  ];

  private ordersService = inject(OrdersService);
  private driverService = inject(DriverManagementService);
  private fleetService = inject(FleetManagementService);
  private changeDetectorRef = inject(ChangeDetectorRef);

  drivers: Driver[] = [];
  vehicles: Vehicle[] = [];
  selectedDriverId = '';
  selectedVehicleId = '';
  dispatching = false;
  dispatchMessage = '';
  deliveryOtp = '';

  // ==========================================
  // DISPLAYED ORDERS
  // ==========================================

  orders: Order[] = [];

  private readonly itemImageUrls = new Map<string, string>();
  private readonly pendingImages = new Set<string>();
  private destroyed = false;

  get reportData(): ReportRow[] {
    return this.orders.map(order => ({
      orderNumber: order.orderNumber ?? order.id,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      organizationName: order.organizationName,
      itemCount: order.itemCount,
      totalAmount: order.totalAmount,
      status: order.status,
      paymentStatus: order.paymentStatus,
      deliveryStatus: order.deliveryStatus,
      orderDate: order.orderDate
    }));
  }

  // ==========================================
  // ORDER STATISTICS
  // ==========================================

  totalOrders = 0;

  activeOrders = 0;

  pendingOrders = 0;

  totalOrderValue = 0;

  private statsLoaded = false;

  // ==========================================
  // UI STATE
  // ==========================================

  loading = false;

  errorMessage = '';

  searchTerm = '';

  // ==========================================
  // PAGINATION
  // ==========================================

  currentPage = 0;

  pageSize = 20;

  totalElements = 0;

  totalPages = 1;

  // ==========================================
  // VIEW MODAL
  // ==========================================

  showViewOrderModal = false;

  selectedOrder: Order | null = null;

  loadingOrder = false;

  viewOrderError = '';

  // ==========================================
  // INITIALIZATION
  // ==========================================

  ngOnInit(): void {

    this.loadOrders();

    this.loadOrderStats();

  }

  // ==========================================
  // LOAD ORDERS
  // ==========================================

  loadOrders(): void {

    this.loading = true;

    this.errorMessage = '';

    this.ordersService
      .getOrders(
        this.currentPage,
        this.pageSize,
        this.searchTerm
      )
      .subscribe({

        next: (response) => {

          this.orders =
            (response.content ?? []).map(order =>
              this.ordersService.mapOrder(order)
            );

          this.totalElements =
            response.totalElements ??
            this.orders.length;

          this.totalPages =
            response.totalPages ?? 1;

          if (!this.statsLoaded || this.totalOrders === 0) {
            this.applyOrderFallbackStats();
          }

          this.loading = false;
          this.loadItemImages(this.orders);
          this.changeDetectorRef.markForCheck();

        },

        error: (error) => {

          console.error(
            'Failed to load orders:',
            error
          );

          this.orders = [];

          this.totalElements = 0;

          this.totalPages = 1;

          this.loading = false;

          if (error?.status === 401) {

            this.errorMessage =
              'Your session has expired. Please log in again.';

          } else if (error?.status === 403) {

            this.errorMessage =
              'You do not have permission to view orders.';

          } else {

            this.errorMessage =
              'Unable to load orders. Please try again.';

          }
          this.changeDetectorRef.markForCheck();

        }

      });

  }

  // ==========================================
  // LOAD ORDER STATISTICS
  // ==========================================

  loadOrderStats(): void {

    this.ordersService
      .getOrderStats()
      .subscribe({

        next: (stats: OrderStatsResponse) => {
          const total = Number(stats.totalOrders ?? 0);
          const active = Number(stats.activeOrders ?? 0);
          const pending = Number(stats.pendingOrders ?? 0);
          const value = Number(stats.totalOrderValue ?? 0);

          if (total > 0 || (this.totalElements === 0 && this.orders.length === 0)) {
            this.statsLoaded = true;
            this.totalOrders = total;
            this.activeOrders = active;
            this.pendingOrders = pending;
            this.totalOrderValue = value;
          } else {
            this.applyOrderFallbackStats();
          }

          this.changeDetectorRef.markForCheck();

        },

        error: (error) => {

          console.error(
            'Failed to load order statistics:',
            error
          );

          this.statsLoaded = false;
          this.applyOrderFallbackStats();
          this.changeDetectorRef.markForCheck();

        }

      });

  }

  private applyOrderFallbackStats(): void {
    this.totalOrders = Math.max(this.totalElements, this.orders.length);
    this.pendingOrders = this.orders.filter(
      order => order.status === 'PENDING'
    ).length;
    this.activeOrders = this.orders.filter(
      order =>
        order.status !== 'DELIVERED' &&
        order.status !== 'CANCELLED' &&
        order.status !== 'FAILED' &&
        order.status !== 'REFUNDED'
    ).length;
    this.totalOrderValue = this.orders.reduce(
      (sum, order) => sum + Number(order.totalAmount ?? 0),
      0
    );
  }

  // ==========================================
  // SEARCH
  // ==========================================

  searchOrders(): void {

    this.currentPage = 0;

    this.loadOrders();

  }

  // ==========================================
  // ==========================================
  // PAGINATION
  // ==========================================

  nextPage(): void {

    if (
      this.currentPage <
      this.totalPages - 1
    ) {

      this.currentPage++;

      this.loadOrders();

    }

  }

  previousPage(): void {

    if (this.currentPage > 0) {

      this.currentPage--;

      this.loadOrders();

    }

  }

  // ==========================================
  // TOTAL ORDER VALUE
  // ==========================================

  getTotalOrderValue(): number {

    return this.totalOrderValue;

  }

  // ==========================================
  // VIEW ORDER
  // ==========================================

  viewOrder(
    orderId: string
  ): void {

    this.viewOrderError = '';

    this.selectedOrder = null;

    this.dispatchMessage = '';

    this.deliveryOtp = '';

    this.loadingOrder = true;

    this.loadDispatchCrew();

    this.showViewOrderModal = true;

    this.ordersService
      .getOrder(orderId)
      .subscribe({

        next: (order: Order) => {

          this.selectedOrder = order;

          this.loadingOrder = false;
          this.loadItemImages([order]);
          this.changeDetectorRef.markForCheck();

        },

        error: (error: any) => {

          console.error(
            'Failed to load order:',
            error
          );

          this.viewOrderError =
            error?.error?.message ||
            'Unable to load order details. Please try again.';

          this.loadingOrder = false;
          this.changeDetectorRef.markForCheck();

        }

      });

  }

  // ==========================================
  // CLOSE VIEW MODAL
  // ==========================================

  get approvedDrivers(): Driver[] {
    return this.drivers.filter(driver => driver.status === 'APPROVED');
  }

  get availableVehicles(): Vehicle[] {
    return this.vehicles.filter(vehicle =>
      vehicle.status === 'AVAILABLE' || vehicle.status === 'ASSIGNED'
    );
  }

  get selectedDispatchVehicle(): Vehicle | null {
    return this.availableVehicles.find(
      vehicle => vehicle.id === this.selectedVehicleId
    ) ?? null;
  }

  get canDispatchOrder(): boolean {
    const status = this.selectedOrder?.status;
    return status === 'PENDING'
      || status === 'CONFIRMED'
      || status === 'PROCESSING'
      || status === 'READY_TO_PACK'
      || status === 'AWAITING_DISPATCH'
      || status === 'IN_TRANSIT';
  }

  loadDispatchCrew(): void {
    this.driverService.getDrivers().subscribe({
      next: drivers => {
        this.drivers = drivers;
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.drivers = [];
        this.changeDetectorRef.markForCheck();
      }
    });
    this.fleetService.getVehicles().subscribe({
      next: vehicles => {
        this.vehicles = vehicles;
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.vehicles = [];
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  dispatchSelectedOrder(): void {
    if (!this.selectedOrder || this.dispatching) {
      return;
    }
    this.dispatching = true;
    this.dispatchMessage = '';
    this.deliveryOtp = '';
    this.ordersService.demoDispatch(
      this.selectedOrder.id,
      this.selectedDriverId,
      this.selectedVehicleId
    ).subscribe({
      next: (result: DemoDispatchResponse) => {
        this.deliveryOtp = result.deliveryOtp;
        this.dispatchMessage = result.message
          || `Trip ${result.tripNumber} dispatched.`;
        this.dispatching = false;
        if (this.selectedOrder && this.isOrderStatus(result.orderStatus)) {
          this.selectedOrder = {
            ...this.selectedOrder,
            status: result.orderStatus
          };
        }
        this.loadOrders();
        this.loadOrderStats();
        this.changeDetectorRef.markForCheck();
      },
      error: (error: { error?: { message?: string } }) => {
        this.dispatching = false;
        const message = error?.error?.message;
        this.dispatchMessage = typeof message === 'string' && message.trim()
          ? message
          : 'Unable to dispatch the driver.';
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  private isOrderStatus(status: string): status is Order['status'] {
    return [
      'PENDING',
      'CONFIRMED',
      'PROCESSING',
      'READY_TO_PACK',
      'AWAITING_DISPATCH',
      'IN_TRANSIT',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
      'FAILED',
      'REFUNDED'
    ].includes(status);
  }

  closeViewOrderModal(): void {

    if (this.loadingOrder) {

      return;

    }

    this.showViewOrderModal = false;

    this.selectedOrder = null;

    this.viewOrderError = '';

  }

  // ==========================================
  // ORDER STATUS CLASS
  // ==========================================

  getStatusClass(
    status?: string | null
  ): string {
    if (!status) {
      return 'pending';
    }

    return status
      .toLowerCase()
      .replace(/_/g, '-');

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

  formatPaymentStatus(status?: string | null): string {
    switch (status) {
      case 'CONFIRMED':
      case 'PAID':
        return 'Paid';
      case 'RECONCILED':
        return 'Reconciled';
      case 'REVERSED':
      case 'REFUNDED':
        return 'Refunded';
      case 'FAILED':
        return 'Failed';
      default:
        return 'Pending';
    }
  }

  previewItems(order: Order): OrderLine[] {
    return (order.items ?? []).slice(0, 3);
  }

  extraItemCount(order: Order): number {
    return Math.max(0, (order.items?.length ?? 0) - 3);
  }

  imageSrc(url?: string): string {
    if (!url) {
      return '';
    }
    return this.itemImageUrls.get(url) ?? '';
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    for (const url of this.itemImageUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.itemImageUrls.clear();
  }

  private loadItemImages(orders: Array<Order | null>): void {
    for (const order of orders) {
      for (const item of order?.items ?? []) {
        this.fetchItemImage(item.imageUrl);
      }
    }
  }

  private fetchItemImage(url?: string): void {
    if (!url || this.itemImageUrls.has(url) || this.pendingImages.has(url)) {
      return;
    }
    this.pendingImages.add(url);
    this.ordersService.fetchImage(url).subscribe({
      next: blob => {
        this.pendingImages.delete(url);
        if (this.destroyed || blob.type.includes('json') || blob.type.startsWith('text/')) {
          return;
        }
        this.itemImageUrls.set(url, URL.createObjectURL(blob));
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.pendingImages.delete(url);
      }
    });
  }

  // ==========================================
  // PAYMENT STATUS CLASS
  // ==========================================

  getPaymentStatusClass(
    status?: string | null
  ): string {
    switch (status) {
      case 'CONFIRMED':
      case 'PAID':
      case 'RECONCILED':
        return 'paid';
      case 'FAILED':
        return 'failed';
      case 'REVERSED':
      case 'REFUNDED':
        return 'refunded';
      default:
        return 'pending';
    }
  }

}

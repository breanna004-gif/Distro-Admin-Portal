import { Injectable, inject } from '@angular/core';
import {
  HttpClient,
  HttpHeaders,
  HttpParams
} from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, shareReplay, switchMap } from 'rxjs';

import { Order } from '../models/order.model';
import { AuthService } from './auth';

export interface OrdersPageResponse {
  content: BackendOrderResponse[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface DemoDispatchResponse {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  tripId: string;
  tripNumber: string;
  stopId: string;
  driverName: string;
  vehicleRegistration: string;
  deliveryOtp: string;
  message: string;
}

export interface OrderStatsResponse {
  totalOrders: number;
  activeOrders: number;
  pendingOrders: number;
  totalOrderValue: number;
}

interface BackendOrderItem {
  id?: string | null;
  stockItemId?: string | null;
  productName?: string | null;
  quantity?: number | null;
  unitPrice?: number | null;
  lineTotal?: number | null;
  imageUrl?: string | null;
}

interface BackendOrderResponse {
  id: string;
  orderNumber?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  organizationId?: string | null;
  organizationName?: string | null;
  totalAmount?: number | null;
  itemCount?: number | null;
  status?: string | null;
  paymentStatus?: string | null;
  deliveryStatus?: string | null;
  deliveryAddress?: string | null;
  placedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  items?: BackendOrderItem[] | null;
}

interface DirectoryUser {
  fullName?: string | null;
  email?: string | null;
}

interface DirectoryOrganization {
  name?: string | null;
}

interface CatalogProduct {
  name?: string | null;
  imageUrl?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class OrdersService {

  private http = inject(HttpClient);
  private authService = inject(AuthService);

  private readonly apiUrl =
    '/api/v1/orders';

  private readonly users = new Map<string, Observable<DirectoryUser>>();
  private readonly organizations = new Map<string, Observable<string | undefined>>();
  private readonly products = new Map<string, Observable<CatalogProduct>>();
  private readonly payments = new Map<string, Observable<string>>();

  private getHeaders(): HttpHeaders {
    const token = this.authService.getToken();

    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
  }

  getOrders(
    page: number = 0,
    size: number = 20,
    search: string = ''
  ): Observable<OrdersPageResponse> {

    let params = new HttpParams()
      .set('page', page)
      .set('size', size);

    if (search.trim()) {
      params = params.set(
        'search',
        search.trim()
      );
    }

    return this.http.get<OrdersPageResponse>(
      this.apiUrl,
      {
        params,
        headers: this.getHeaders()
      }
    ).pipe(
      switchMap(page =>
        this.enrichOrders(page.content ?? []).pipe(
          map(content => ({ ...page, content }))
        )
      )
    );
  }

  getOrder(
    orderId: string
  ): Observable<Order> {

    return this.http
      .get<BackendOrderResponse>(
        `${this.apiUrl}/${orderId}`,
        {
          headers: this.getHeaders()
        }
      )
      .pipe(
        switchMap(order => this.enrichOrder(order)),
        map(order => this.mapOrder(order))
      );
  }

  fetchImage(path: string): Observable<Blob> {
    const token = this.authService.getToken();

    return this.http.get(path, {
      headers: new HttpHeaders({
        Authorization: `Bearer ${token}`,
        'X-Skip-Global-Error-Toast': '1'
      }),
      responseType: 'blob'
    });
  }

  getOrderStats(): Observable<OrderStatsResponse> {

    return this.http.get<Record<string, unknown>>(
      `${this.apiUrl}/stats`,
      {
        headers: this.getHeaders()
      }
    ).pipe(
      map(raw => {
        const record = (raw && typeof raw['data'] === 'object' && raw['data'] !== null
          ? raw['data']
          : raw) as Record<string, unknown>;

        const totalOrders = Number(
          record?.['totalOrders'] ??
          record?.['total'] ??
          record?.['orderCount'] ??
          record?.['count'] ??
          0
        ) || 0;
        const pendingOrders = Number(
          record?.['pendingOrders'] ??
          record?.['pending'] ??
          record?.['pendingOrderCount'] ??
          0
        ) || 0;
        const activeOrders = Number(
          record?.['activeOrders'] ??
          record?.['active'] ??
          record?.['activeOrderCount'] ??
          Math.max(0, totalOrders - pendingOrders)
        ) || 0;
        const totalOrderValue = Number(
          record?.['totalOrderValue'] ??
          record?.['totalValue'] ??
          record?.['totalRevenue'] ??
          record?.['revenue'] ??
          record?.['amount'] ??
          0
        ) || 0;

        return {
          totalOrders,
          activeOrders,
          pendingOrders,
          totalOrderValue
        };
      })
    );
  }

  createOrder(
    order: Partial<Order>
  ): Observable<Order> {

    return this.http.post<Order>(
      this.apiUrl,
      order,
      {
        headers: this.getHeaders()
      }
    );
  }

  updateOrder(
    orderId: string,
    order: Partial<Order>
  ): Observable<Order> {

    return this.http.put<Order>(
      `${this.apiUrl}/${orderId}`,
      order,
      {
        headers: this.getHeaders()
      }
    );
  }

  demoDispatch(
    orderId: string,
    driverId: string,
    vehicleId: string
  ): Observable<DemoDispatchResponse> {
    return this.http.post<DemoDispatchResponse>(
      `/api/v1/admin/orders/${orderId}/demo-dispatch`,
      { driverId, vehicleId },
      { headers: this.getHeaders() }
    );
  }

  updateOrderStatus(
    orderId: string,
    status: Order['status']
  ): Observable<Order> {

    return this.http.patch<Order>(
      `${this.apiUrl}/${orderId}/status`,
      { status },
      {
        headers: this.getHeaders()
      }
    );
  }

  getOrderItems(
    orderId: string
  ): Observable<any> {

    return this.http.get<any>(
      `${this.apiUrl}/${orderId}/items`,
      {
        headers: this.getHeaders()
      }
    );
  }

  mapOrder(
    order: BackendOrderResponse
  ): Order {
    const items = (order.items ?? []).map((item, index) => ({
      id: item.id || `${order.id}-item-${index}`,
      productName: item.productName?.trim() || 'Product',
      quantity: Number(item.quantity ?? 0),
      unitPrice: Number(item.unitPrice ?? 0),
      lineTotal: Number(item.lineTotal ?? (Number(item.unitPrice ?? 0) * Number(item.quantity ?? 0))),
      imageUrl: item.imageUrl?.trim() || undefined
    }));
    const counted = items.reduce((sum, item) => sum + item.quantity, 0);

    return {
      id: order.id,
      orderNumber: order.orderNumber ?? undefined,
      customerName: order.customerName?.trim() || 'Customer',
      customerEmail: order.customerEmail?.trim() || undefined,
      organizationName: order.organizationName?.trim() || undefined,
      organizationId: order.organizationId ?? undefined,
      totalAmount: Number(order.totalAmount ?? 0),
      itemCount: counted || Number(order.itemCount ?? items.length),
      items,
      orderDate: order.placedAt ?? order.createdAt ?? '',
      status: this.orderStatus(order.status),
      paymentStatus: order.paymentStatus || 'PENDING',
      deliveryStatus: this.deliveryStatus(order.deliveryStatus || order.status),
      deliveryAddress: order.deliveryAddress ?? undefined,
      createdAt: order.createdAt ?? order.placedAt ?? undefined,
      updatedAt: order.updatedAt ?? undefined
    };
  }

  private enrichOrders(
    orders: BackendOrderResponse[]
  ): Observable<BackendOrderResponse[]> {
    if (orders.length === 0) {
      return of([]);
    }
    return forkJoin(orders.map(order => this.enrichOrder(order)));
  }

  private enrichOrder(
    order: BackendOrderResponse
  ): Observable<BackendOrderResponse> {
    const customer: Observable<DirectoryUser> = order.customerName
      ? of({ fullName: order.customerName, email: order.customerEmail })
      : order.customerId
        ? this.customer(order.customerId)
        : of({});
    const organization = order.organizationName
      ? of(order.organizationName)
      : order.organizationId
        ? this.organizationName(order.organizationId)
        : of(undefined);
    const payment = order.paymentStatus
      ? of(order.paymentStatus)
      : this.paymentStatus(order.id);
    const items = this.enrichItems(order.items ?? []);

    return forkJoin({ customer, organization, payment, items }).pipe(
      map(details => ({
        ...order,
        customerName: order.customerName || details.customer.fullName || undefined,
        customerEmail: order.customerEmail || details.customer.email || undefined,
        organizationName: order.organizationName || details.organization,
        paymentStatus: details.payment || 'PENDING',
        items: details.items
      })),
      catchError(() => of({
        ...order,
        paymentStatus: order.paymentStatus || 'PENDING'
      }))
    );
  }

  private enrichItems(
    items: BackendOrderItem[]
  ): Observable<BackendOrderItem[]> {
    if (items.length === 0) {
      return of([]);
    }
    return forkJoin(items.map(item => {
      if (item.productName || !item.stockItemId) {
        return of(item);
      }
      return this.product(item.stockItemId).pipe(
        map(product => ({
          ...item,
          productName: product.name || 'Product',
          imageUrl: item.imageUrl || product.imageUrl || undefined
        }))
      );
    }));
  }

  private customer(userId: string): Observable<DirectoryUser> {
    const cached = this.users.get(userId);
    if (cached) {
      return cached;
    }
    const request = this.http.get<DirectoryUser>(
      `/api/admin/users/${userId}`,
      { headers: this.quietHeaders() }
    ).pipe(
      catchError(() => of<DirectoryUser>({})),
      shareReplay(1)
    );
    this.users.set(userId, request);
    return request;
  }

  private organizationName(organizationId: string): Observable<string | undefined> {
    const cached = this.organizations.get(organizationId);
    if (cached) {
      return cached;
    }
    const request = this.http.get<DirectoryOrganization>(
      `/api/organizations/${organizationId}`,
      { headers: this.quietHeaders() }
    ).pipe(
      map(organization => organization.name?.trim() || undefined),
      catchError(() => of(undefined)),
      shareReplay(1)
    );
    this.organizations.set(organizationId, request);
    return request;
  }

  private product(productId: string): Observable<CatalogProduct> {
    const cached = this.products.get(productId);
    if (cached) {
      return cached;
    }
    const request = this.http.get<CatalogProduct>(
      `/api/v1/products/${productId}`,
      { headers: this.quietHeaders() }
    ).pipe(
      catchError(() => this.http.get<CatalogProduct>(
        `/api/admin/stock/${productId}`,
        { headers: this.quietHeaders() }
      )),
      catchError(() => of<CatalogProduct>({})),
      shareReplay(1)
    );
    this.products.set(productId, request);
    return request;
  }

  private paymentStatus(orderId: string): Observable<string> {
    const cached = this.payments.get(orderId);
    if (cached) {
      return cached;
    }
    const request = this.http.get<{ status?: string | null }>(
      `${this.apiUrl}/${orderId}/payments`,
      { headers: this.quietHeaders() }
    ).pipe(
      map(payment => payment.status || 'PENDING'),
      catchError(() => of('PENDING')),
      shareReplay(1)
    );
    this.payments.set(orderId, request);
    return request;
  }

  private quietHeaders(): HttpHeaders {
    return this.getHeaders().set('X-Skip-Global-Error-Toast', '1');
  }

  private orderStatus(status?: string | null): Order['status'] {
    const known: Order['status'][] = [
      'PENDING', 'CONFIRMED', 'PROCESSING', 'READY_TO_PACK',
      'AWAITING_DISPATCH', 'IN_TRANSIT', 'SHIPPED', 'DELIVERED',
      'CANCELLED', 'FAILED', 'REFUNDED'
    ];
    return known.find(value => value === status) ?? 'PENDING';
  }

  private deliveryStatus(status?: string | null): Order['deliveryStatus'] {
    switch (status) {
      case 'IN_TRANSIT':
      case 'SHIPPED':
        return 'IN_TRANSIT';
      case 'DELIVERED':
        return 'DELIVERED';
      case 'FAILED':
      case 'CANCELLED':
        return 'FAILED';
      case 'ASSIGNED':
      case 'AWAITING_DISPATCH':
        return 'ASSIGNED';
      default:
        return 'PENDING';
    }
  }
}

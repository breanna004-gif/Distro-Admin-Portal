import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { Payment } from '../models/payment.model';

interface PaymentApiRow extends Omit<Partial<Payment>, 'status'> {
  id: string; orderId?: string; amount: number; status?: string;
  mpesaReceiptNumber?: string; confirmedAt?: string; initiatedAt?: string;
}
export interface PaymentsPage { content: Payment[]; totalElements: number; totalPages: number; number?: number; size?: number; }
export interface ActivityFilters {
  from?: string; to?: string; transactionType?: string; provider?: string;
  providerMode?: string; status?: string; organizationId?: string; search?: string;
  page?: number; size?: number;
}

function displayPayment(row: PaymentApiRow): Payment {
  const status = row.status === 'CONFIRMED' || row.status === 'RECONCILED' ? 'SUCCESS' : (row.status ?? 'UNKNOWN');
  return {
    ...row,
    id: row.id,
    orderId: row.orderId ?? '',
    customerName: row.customerName ?? '',
    amount: row.amount,
    currency: row.currency ?? 'KES',
    method: row.method ?? 'OTHER',
    status: status as Payment['status'],
    transactionReference: row.transactionReference ?? row.mpesaReceiptNumber,
    paymentDate: row.paymentDate ?? row.confirmedAt ?? row.initiatedAt,
    createdAt: row.createdAt ?? row.initiatedAt,
    demo: row.demo ?? row.providerMode === 'DEMO'
  };
}

@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private http = inject(HttpClient);
  private readonly apiUrl = '/api/v1/admin/payments';

  getActivity(filters: ActivityFilters): Observable<PaymentsPage> {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    });
    return this.http.get<{content: PaymentApiRow[]; totalElements: number; totalPages: number; number?: number; size?: number}>(`${this.apiUrl}/activity`, { params }).pipe(
      map(page => ({ ...page, content: (page.content ?? []).map(displayPayment) })),
      switchMap(page => this.withCustomerNames(page.content).pipe(
        map(content => ({ ...page, content }))
      ))
    );
  }

  getPayments(page = 0, size = 20, search = ''): Observable<PaymentsPage | Payment[]> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<PaymentsPage | PaymentApiRow[]>(this.apiUrl, { params }).pipe(
      map(response =>
        Array.isArray(response)
          ? response.map(displayPayment)
          : { ...response, content: (response.content ?? []).map(displayPayment) }
      ),
      switchMap(response => {
        if (Array.isArray(response)) {
          return this.withCustomerNames(response);
        }
        return this.withCustomerNames(response.content).pipe(
          map(content => ({ ...response, content }))
        );
      })
    );
  }

  getPayment(paymentId: string): Observable<Payment> {
    return this.http.get<PaymentApiRow>(`${this.apiUrl}/${paymentId}`).pipe(
      map(displayPayment),
      switchMap(payment => this.withCustomerNames([payment])),
      map(payments => payments[0])
    );
  }

  getOrderPayments(orderId: string): Observable<Payment[]> {
    return this.http.get<Payment[]>(`/api/v1/orders/${orderId}/payments`);
  }

  updatePaymentStatus(paymentId: string, status: Payment['status']): Observable<Payment> {
    return this.http.patch<Payment>(`${this.apiUrl}/${paymentId}/status`, { status });
  }

  reversePayment(paymentId: string): Observable<Payment> {
    return this.http.post<Payment>(`${this.apiUrl}/${paymentId}/reverse`, {});
  }

  private withCustomerNames(payments: Payment[]): Observable<Payment[]> {
    if (payments.length === 0) {
      return of(payments);
    }
    return forkJoin(payments.map(payment => this.withCustomerName(payment)));
  }

  private withCustomerName(payment: Payment): Observable<Payment> {
    if (payment.customerName?.trim() || !payment.orderId) {
      return of(payment);
    }
    return this.http.get<{ customerId?: string }>(`/api/v1/orders/${payment.orderId}`).pipe(
      switchMap(order => {
        if (!order.customerId) {
          return of(payment);
        }
        return this.http.get<{ fullName?: string }>(`/api/admin/users/${order.customerId}`).pipe(
          map(user => ({
            ...payment,
            customerName: user.fullName?.trim() || payment.customerName
          })),
          catchError(() => of(payment))
        );
      }),
      catchError(() => of(payment))
    );
  }
}

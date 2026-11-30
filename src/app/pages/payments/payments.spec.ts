import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi, describe, beforeEach, it, expect } from 'vitest';

import { Payment } from '../../models/payment.model';
import { PaymentsService } from '../../services/payments';
import { Payments } from './payments';

describe('Payments', () => {
  const payment: Payment = {
    id: 'payment-id',
    orderId: 'order-id',
    customerName: 'John Doe',
    amount: 1250,
    currency: 'KES',
    method: 'MPESA',
    status: 'PAID',
    transactionType: 'CUSTOMER_ORDER',
    provider: 'DARAJA',
    providerMode: 'LIVE'
  };

  let component: Payments;
  let getActivity: ReturnType<typeof vi.fn>;
  let getPayment: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getActivity = vi.fn(() => of({
      content: [payment],
      totalElements: 1,
      totalPages: 1
    }));
    getPayment = vi.fn(() => of(payment));

    TestBed.configureTestingModule({
      imports: [Payments],
      providers: [
        {
          provide: PaymentsService,
          useValue: { getActivity, getPayment }
        }
      ]
    });

    component = TestBed.createComponent(Payments).componentInstance;
  });

  it('loads payment activity on init', () => {
    component.ngOnInit();

    expect(getActivity).toHaveBeenCalled();
    expect(component.payments).toEqual([payment]);
    expect(component.totalElements).toBe(1);
  });

  it('loads payment details for a customer order', () => {
    component.openDetail(payment);

    expect(getPayment).toHaveBeenCalledWith('payment-id');
    expect(component.selected).toEqual(payment);
    expect(component.detailLoading).toBe(false);
  });

  it('closes detail drawer', () => {
    component.selected = payment;
    component.closeDetail();

    expect(component.selected).toBeNull();
    expect(component.detailError).toBe('');
  });
});

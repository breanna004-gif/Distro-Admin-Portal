import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi, describe, beforeEach, it, expect } from 'vitest';
import { ActivatedRoute, Router } from '@angular/router';

import { Payment } from '../../models/payment.model';
import { PaymentsService } from '../../services/payments';
import { FinancialOperationsService } from '../../services/financial-operations';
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
  let routerMock: { navigate: ReturnType<typeof vi.fn> };
  let routeMock: { snapshot: { queryParamMap: { get: ReturnType<typeof vi.fn> } } };

  beforeEach(() => {
    getActivity = vi.fn(() => of({
      content: [payment],
      totalElements: 1,
      totalPages: 1
    }));
    getPayment = vi.fn(() => of(payment));
    routerMock = { navigate: vi.fn() };
    routeMock = { snapshot: { queryParamMap: { get: vi.fn(() => null) } } };

    TestBed.configureTestingModule({
      imports: [Payments],
      providers: [
        {
          provide: PaymentsService,
          useValue: { getActivity, getPayment }
        },
        {
          provide: FinancialOperationsService,
          useValue: {
            getSettlements: vi.fn(() => of({ content: [] })),
            getBatches: vi.fn(() => of([]))
          }
        },
        { provide: Router, useValue: routerMock },
        { provide: ActivatedRoute, useValue: routeMock }
      ]
    });

    component = TestBed.createComponent(Payments).componentInstance;
  });

  it('loads payment activity on init', () => {
    component.ngOnInit();

    expect(getActivity).toHaveBeenCalled();
    expect(component.payments).toEqual([payment]);
    expect(component.totalElements).toBe(1);
    expect(component.currentSection).toBe('activity');
  });

  it('initializes to operations section if queryParam tab=operations', () => {
    routeMock.snapshot.queryParamMap.get.mockReturnValue('operations');
    component.ngOnInit();

    expect(component.currentSection).toBe('operations');
  });

  it('switches between activity and operations sections', () => {
    component.setSection('operations');

    expect(component.currentSection).toBe('operations');
    expect(routerMock.navigate).toHaveBeenCalledWith([], {
      queryParams: { tab: 'operations' },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });

    component.setSection('activity');
    expect(component.currentSection).toBe('activity');
    expect(routerMock.navigate).toHaveBeenCalledWith([], {
      queryParams: { tab: 'activity' },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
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

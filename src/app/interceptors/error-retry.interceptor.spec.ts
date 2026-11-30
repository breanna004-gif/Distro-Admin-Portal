import { TestBed } from '@angular/core/testing';
import {
  HttpErrorResponse,
  HttpRequest,
  HttpResponse
} from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { RETRY_DELAY_FN, errorRetryInterceptor } from './error-retry.interceptor';
import { ToastService } from '../services/toast.service';

describe('errorRetryInterceptor', () => {
  let toastMock: {
    error: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    toastMock = {
      error: vi.fn(),
      warning: vi.fn()
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: ToastService, useValue: toastMock },
        { provide: RETRY_DELAY_FN, useValue: () => 0 }
      ]
    });
  });

  it('passes successful requests through transparently', () => {
    const request = new HttpRequest('GET', '/api/v1/orders');
    let called = false;

    TestBed.runInInjectionContext(() => {
      errorRetryInterceptor(request, () => {
        called = true;
        return of(new HttpResponse({ status: 200 }));
      }).subscribe();
    });

    expect(called).toBe(true);
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it('does NOT retry mutating requests like POST and shows server error toast on 500', () => {
    const request = new HttpRequest('POST', '/api/v1/orders', { id: 'order-1' });
    let attempts = 0;

    TestBed.runInInjectionContext(() => {
      errorRetryInterceptor(request, () => {
        attempts++;
        return throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Internal Error' }));
      }).subscribe({
        error: () => {}
      });
    });

    expect(attempts).toBe(1);
    expect(toastMock.error).toHaveBeenCalledWith(
      expect.stringContaining('Server error encountered'),
      'System Error',
      5000
    );
  });

  it('retries idempotent GET requests on 503 and succeeds on second attempt', async () => {
    const request = new HttpRequest('GET', '/api/v1/products');
    let attempts = 0;

    await TestBed.runInInjectionContext(() => {
      return firstValueFrom(
        errorRetryInterceptor(request, () => {
          attempts++;
          if (attempts === 1) {
            return throwError(() => new HttpErrorResponse({ status: 503, statusText: 'Unavailable' }));
          }
          return of(new HttpResponse({ status: 200, body: [] }));
        })
      );
    });

    expect(attempts).toBe(2);
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it('shows network error toast on status 0', () => {
    const request = new HttpRequest('POST', '/api/v1/payments', {});

    TestBed.runInInjectionContext(() => {
      errorRetryInterceptor(request, () => {
        return throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' }));
      }).subscribe({
        error: () => {}
      });
    });

    expect(toastMock.error).toHaveBeenCalledWith(
      expect.stringContaining('Unable to reach server'),
      'Network Error',
      5000
    );
  });

  it('shows warning toast on 403 access denied', () => {
    const request = new HttpRequest('GET', '/api/v1/admin/restricted');

    TestBed.runInInjectionContext(() => {
      errorRetryInterceptor(request, () => {
        return throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' }));
      }).subscribe({
        error: () => {}
      });
    });

    expect(toastMock.warning).toHaveBeenCalledWith(
      expect.stringContaining('Access denied'),
      'Unauthorized Action',
      4500
    );
  });

  it('skips global toast when X-Skip-Global-Error-Toast header is set', () => {
    const request = new HttpRequest('GET', '/api/v1/metrics', null, {
      headers: new (class {
        private h = new Map([['X-Skip-Global-Error-Toast', 'true']]);
        has(name: string) { return this.h.has(name); }
        delete(name: string) {
          const next = new Map(this.h);
          next.delete(name);
          return this as any;
        }
      })() as any
    });

    TestBed.runInInjectionContext(() => {
      errorRetryInterceptor(request, () => {
        return throwError(() => new HttpErrorResponse({ status: 500 }));
      }).subscribe({
        error: () => {}
      });
    });

    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it('strips internal headers before sending downstream', () => {
    let forwardedRequest: HttpRequest<unknown> | undefined;
    const request = new HttpRequest('GET', '/api/v1/items').clone({
      setHeaders: {
        'X-Retry-Safe': 'true',
        'X-Skip-Global-Error-Toast': 'true'
      }
    });

    TestBed.runInInjectionContext(() => {
      errorRetryInterceptor(request, nextReq => {
        forwardedRequest = nextReq;
        return of(new HttpResponse());
      }).subscribe();
    });

    expect(forwardedRequest).toBeDefined();
    expect(forwardedRequest!.headers.has('X-Retry-Safe')).toBe(false);
    expect(forwardedRequest!.headers.has('X-Skip-Global-Error-Toast')).toBe(false);
  });
});

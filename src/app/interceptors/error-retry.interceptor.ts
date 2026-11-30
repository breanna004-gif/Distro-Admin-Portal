import { InjectionToken, inject } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpRequest
} from '@angular/common/http';
import { Observable, catchError, defer, retry, throwError, timer } from 'rxjs';
import { ToastService } from '../services/toast.service';

export const RETRY_DELAY_FN = new InjectionToken<(count: number) => number>(
  'RETRY_DELAY_FN',
  {
    providedIn: 'root',
    factory: () => (retryCount: number) => 500 * Math.pow(2, retryCount - 1)
  }
);

const MAX_SAFE_RETRIES = 2;
const RETRYABLE_STATUS_CODES = new Set([0, 408, 429, 502, 503, 504]);

export const errorRetryInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const getDelay = inject(RETRY_DELAY_FN, { optional: true }) || ((count: number) => 500 * Math.pow(2, count - 1));

  const isSafeForRetry =
    req.method === 'GET' || req.headers.has('X-Retry-Safe');

  const skipGlobalToast = req.headers.has('X-Skip-Global-Error-Toast');
  const isAuthEndpoint = /\/api\/auth(?:\/|$)/.test(req.url);

  // Clean custom internal headers before passing downstream
  let requestToSend: HttpRequest<unknown> = req;
  if (req.headers.has('X-Retry-Safe') || req.headers.has('X-Skip-Global-Error-Toast')) {
    requestToSend = req.clone({
      headers: req.headers
        .delete('X-Retry-Safe')
        .delete('X-Skip-Global-Error-Toast')
    });
  }

  let requestStream$: Observable<HttpEvent<unknown>> = defer(() => next(requestToSend));

  if (isSafeForRetry && !isAuthEndpoint) {
    requestStream$ = requestStream$.pipe(
      retry({
        count: MAX_SAFE_RETRIES,
        delay: (error: unknown, retryCount: number) => {
          if (
            error instanceof HttpErrorResponse &&
            RETRYABLE_STATUS_CODES.has(error.status)
          ) {
            const delayMs = getDelay(retryCount);
            return timer(delayMs);
          }
          return throwError(() => error);
        }
      })
    );
  }

  return requestStream$.pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && !skipGlobalToast && !isAuthEndpoint) {
        if (error.status === 0) {
          toast.error(
            'Unable to reach server. Please check your internet connection.',
            'Network Error',
            5000
          );
        } else if (error.status >= 500) {
          const detail = error.error?.message || error.statusText || `${error.status}`;
          toast.error(
            `Server error encountered: ${detail}`,
            'System Error',
            5000
          );
        } else if (error.status === 403) {
          toast.warning(
            'Access denied. You do not have sufficient permissions for this action.',
            'Unauthorized Action',
            4500
          );
        }
      }

      return throwError(() => error);
    })
  );
};

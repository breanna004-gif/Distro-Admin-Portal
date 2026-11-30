import { TestBed } from '@angular/core/testing';
import { describe, beforeEach, afterEach, it, expect, vi } from 'vitest';
import { ConnectivityService } from './connectivity.service';
import { ToastService } from './toast.service';

describe('ConnectivityService', () => {
  let service: ConnectivityService;
  let toastMock: { success: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    toastMock = {
      success: vi.fn(),
      warning: vi.fn()
    };

    TestBed.configureTestingModule({
      providers: [
        ConnectivityService,
        { provide: ToastService, useValue: toastMock }
      ]
    });

    service = TestBed.inject(ConnectivityService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('initializes with online status', () => {
    expect(typeof service.isOnline()).toBe('boolean');
  });

  it('handles offline event and shows warning toast', () => {
    window.dispatchEvent(new Event('offline'));

    expect(service.isOnline()).toBe(false);
    expect(toastMock.warning).toHaveBeenCalledWith(
      expect.stringContaining('offline'),
      'Connection Lost',
      7000
    );
  });

  it('handles online event and shows success toast', () => {
    // First trigger offline
    window.dispatchEvent(new Event('offline'));
    expect(service.isOnline()).toBe(false);

    // Then restore online
    window.dispatchEvent(new Event('online'));
    expect(service.isOnline()).toBe(true);
    expect(toastMock.success).toHaveBeenCalledWith(
      expect.stringContaining('restored'),
      'Back Online',
      4000
    );
  });

  it('manually checks connectivity', () => {
    const status = service.checkConnectivity();
    expect(status).toBe(service.isOnline());
  });
});

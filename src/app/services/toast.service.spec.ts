import { TestBed } from '@angular/core/testing';
import { describe, beforeEach, afterEach, it, expect, vi } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [ToastService]
    });
    service = TestBed.inject(ToastService);
  });

  afterEach(() => {
    service.clear();
    vi.useRealTimers();
  });

  it('adds a success toast', () => {
    const id = service.success('Operation succeeded', 'Done');
    expect(id).toBeTruthy();

    const toasts = service.toasts();
    expect(toasts.length).toBe(1);
    expect(toasts[0].message).toBe('Operation succeeded');
    expect(toasts[0].title).toBe('Done');
    expect(toasts[0].type).toBe('success');
  });

  it('adds an error toast with default title', () => {
    service.error('Failed to save data');

    const toasts = service.toasts();
    expect(toasts.length).toBe(1);
    expect(toasts[0].title).toBe('Error');
    expect(toasts[0].type).toBe('error');
    expect(toasts[0].durationMs).toBe(6000);
  });

  it('adds warning and info toasts', () => {
    service.warning('Low battery', 'Warning');
    service.info('Update available', 'Info');

    const toasts = service.toasts();
    expect(toasts.length).toBe(2);
    expect(toasts[0].type).toBe('warning');
    expect(toasts[1].type).toBe('info');
  });

  it('dismisses a toast by id', () => {
    const id1 = service.success('First');
    const id2 = service.success('Second');

    expect(service.toasts().length).toBe(2);
    service.dismiss(id1);

    const toasts = service.toasts();
    expect(toasts.length).toBe(1);
    expect(toasts[0].id).toBe(id2);
  });

  it('clears all toasts', () => {
    service.success('First');
    service.error('Second');
    expect(service.toasts().length).toBe(2);

    service.clear();
    expect(service.toasts().length).toBe(0);
  });

  it('auto-dismisses toast after duration', () => {
    service.info('Temporary message', 'Notice', 3000);
    expect(service.toasts().length).toBe(1);

    vi.advanceTimersByTime(2999);
    expect(service.toasts().length).toBe(1);

    vi.advanceTimersByTime(2);
    expect(service.toasts().length).toBe(0);
  });
});

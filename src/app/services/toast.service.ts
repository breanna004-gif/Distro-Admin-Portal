import { Injectable, signal } from '@angular/core';
import { Toast, ToastType } from '../models/toast.model';

@Injectable({
  providedIn: 'root'
})
export class ToastService {
  private readonly toastsSignal = signal<Toast[]>([]);
  readonly toasts = this.toastsSignal.asReadonly();

  private readonly timeouts = new Map<string, ReturnType<typeof setTimeout>>();

  show(
    message: string,
    options?: {
      type?: ToastType;
      title?: string;
      durationMs?: number;
    }
  ): string {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const type = options?.type || 'info';
    const durationMs = options?.durationMs ?? (type === 'error' || type === 'warning' ? 6000 : 4500);

    const newToast: Toast = {
      id,
      type,
      title: options?.title,
      message,
      durationMs,
      timestamp: Date.now()
    };

    this.toastsSignal.update(current => [...current, newToast]);

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
      this.timeouts.set(id, timer);
    }

    return id;
  }

  success(message: string, title = 'Success', durationMs?: number): string {
    return this.show(message, { type: 'success', title, durationMs });
  }

  error(message: string, title = 'Error', durationMs?: number): string {
    return this.show(message, { type: 'error', title, durationMs });
  }

  warning(message: string, title = 'Warning', durationMs?: number): string {
    return this.show(message, { type: 'warning', title, durationMs });
  }

  info(message: string, title = 'Notice', durationMs?: number): string {
    return this.show(message, { type: 'info', title, durationMs });
  }

  dismiss(id: string): void {
    const timer = this.timeouts.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timeouts.delete(id);
    }
    this.toastsSignal.update(current => current.filter(t => t.id !== id));
  }

  clear(): void {
    this.timeouts.forEach(timer => clearTimeout(timer));
    this.timeouts.clear();
    this.toastsSignal.set([]);
  }
}

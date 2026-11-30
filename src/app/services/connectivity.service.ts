import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { ToastService } from './toast.service';

@Injectable({
  providedIn: 'root'
})
export class ConnectivityService implements OnDestroy {
  private readonly toast = inject(ToastService);

  private readonly isOnlineSignal = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  readonly isOnline = this.isOnlineSignal.asReadonly();

  private onlineListener: (() => void) | null = null;
  private offlineListener: (() => void) | null = null;

  constructor() {
    this.initListeners();
  }

  private initListeners(): void {
    if (typeof window === 'undefined') return;

    this.onlineListener = () => {
      this.isOnlineSignal.set(true);
      this.toast.success('Internet connection restored. Synchronizing live data...', 'Back Online', 4000);
    };

    this.offlineListener = () => {
      this.isOnlineSignal.set(false);
      this.toast.warning(
        'You are currently offline. Platform changes will not sync until connectivity is restored.',
        'Connection Lost',
        7000
      );
    };

    window.addEventListener('online', this.onlineListener);
    window.addEventListener('offline', this.offlineListener);
  }

  checkConnectivity(): boolean {
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.isOnlineSignal.set(online);
    return online;
  }

  ngOnDestroy(): void {
    if (typeof window === 'undefined') return;
    if (this.onlineListener) {
      window.removeEventListener('online', this.onlineListener);
    }
    if (this.offlineListener) {
      window.removeEventListener('offline', this.offlineListener);
    }
  }
}

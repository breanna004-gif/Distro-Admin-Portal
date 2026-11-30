import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ConnectivityService } from '../../../services/connectivity.service';

@Component({
  selector: 'app-offline-banner',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './offline-banner.html',
  styleUrl: './offline-banner.css'
})
export class OfflineBanner {
  private readonly connectivity = inject(ConnectivityService);

  get isOffline(): boolean {
    return !this.connectivity.isOnline();
  }

  checkAgain(): void {
    this.connectivity.checkConnectivity();
  }
}

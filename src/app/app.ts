import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastContainer } from './shared/components/toast-container/toast-container';
import { OfflineBanner } from './shared/components/offline-banner/offline-banner';

@Component({
  imports: [RouterOutlet, ToastContainer, OfflineBanner],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('angular-admin-practice');
}

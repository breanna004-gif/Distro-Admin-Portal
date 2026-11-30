import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from '../../../services/toast.service';
import { Toast } from '../../../models/toast.model';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './toast-container.html',
  styleUrl: './toast-container.css'
})
export class ToastContainer {
  readonly toastService = inject(ToastService);

  get toasts(): Toast[] {
    return this.toastService.toasts();
  }

  dismiss(id: string): void {
    this.toastService.dismiss(id);
  }
}

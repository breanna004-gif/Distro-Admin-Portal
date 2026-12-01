import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';

import { AuthService } from '../../services/auth';
import { ThemeService } from '../../services/theme';
import { ToastService } from '../../services/toast.service';
import { User } from '../../models/user.model';

interface PlatformSettings {
  id?: number;
  platformName: string;
  currency: string;
  timezone: string;
  lowStockThreshold: number;
  emailNotifications: boolean;
  systemNotifications: boolean;
  updatedAt?: string;
}

export type SettingsSection =
  | 'ALL'
  | 'GENERAL'
  | 'APPEARANCE'
  | 'INVENTORY'
  | 'NOTIFICATIONS'
  | 'ACCOUNT';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe],
  templateUrl: './settings.html',
  styleUrl: './settings.css'
})
export class Settings implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService, { optional: true });
  private readonly themeService = inject(ThemeService, { optional: true });
  private readonly toastService = inject(ToastService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly apiUrl = '/api/v1/settings';

  private readonly defaults: PlatformSettings = {
    platformName: 'MyDistro',
    currency: 'KES',
    timezone: 'Africa/Nairobi',
    lowStockThreshold: 10,
    emailNotifications: true,
    systemNotifications: true
  };

  private originalSettings: PlatformSettings = { ...this.defaults };

  platformName = this.defaults.platformName;
  currency = this.defaults.currency;
  timezone = this.defaults.timezone;
  lowStockThreshold = this.defaults.lowStockThreshold;
  emailNotifications = this.defaults.emailNotifications;
  systemNotifications = this.defaults.systemNotifications;
  lastUpdatedAt?: string;

  activeSection: SettingsSection = 'ALL';
  isDarkMode = false;
  currentUser: User | null = null;

  isLoading = false;
  isSaving = false;
  hasLoadedSettings = false;
  loadError = '';
  saveError = '';
  saveSuccess = '';
  validationErrors: {
    platformName?: string;
    currency?: string;
    lowStockThreshold?: string;
  } = {};

  ngOnInit(): void {
    this.isDarkMode = this.themeService?.isDarkMode() ?? false;
    this.themeService?.isDark$
      ?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(isDark => {
        this.isDarkMode = isDark;
        this.cdr.markForCheck();
      });

    this.loadProfile();
    this.loadSettings();
  }

  get hasUnsavedChanges(): boolean {
    return (
      this.platformName.trim() !== this.originalSettings.platformName ||
      this.currency !== this.originalSettings.currency ||
      this.timezone !== this.originalSettings.timezone ||
      Number(this.lowStockThreshold) !== Number(this.originalSettings.lowStockThreshold) ||
      this.emailNotifications !== this.originalSettings.emailNotifications ||
      this.systemNotifications !== this.originalSettings.systemNotifications
    );
  }

  get formattedCurrencyPreview(): string {
    try {
      return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: this.currency,
        maximumFractionDigits: 0
      }).format(12500);
    } catch {
      return `${this.currency} 12,500`;
    }
  }

  get formattedTimePreview(): string {
    try {
      return new Intl.DateTimeFormat('en-KE', {
        timeZone: this.timezone,
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date());
    } catch {
      return this.timezone;
    }
  }

  setSection(section: SettingsSection): void {
    this.activeSection = section;
  }

  setTheme(mode: 'light' | 'dark'): void {
    if (!this.themeService) {
      return;
    }
    if (mode === 'dark') {
      this.themeService.setDarkMode();
    } else {
      this.themeService.setLightMode();
    }
    this.isDarkMode = this.themeService.isDarkMode();
  }

  loadSettings(): void {
    this.isLoading = true;
    this.loadError = '';

    this.http
      .get<PlatformSettings>(this.apiUrl)
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: settings => {
          this.applySettings(settings);
          this.originalSettings = { ...settings };
          this.lastUpdatedAt = settings.updatedAt;
          this.hasLoadedSettings = true;
          this.validationErrors = {};
        },
        error: (error: HttpErrorResponse) => {
          console.error('Failed to load platform settings:', error);
          this.loadError = this.getErrorMessage(
            error,
            'Could not load saved settings from the server. Showing defaults.'
          );
        }
      });
  }

  saveSettings(): void {
    if (this.isSaving || this.isLoading) {
      return;
    }

    this.saveError = '';
    this.saveSuccess = '';
    this.validationErrors = {};

    const trimmedName = this.platformName.trim();
    if (!trimmedName) {
      this.validationErrors.platformName = 'Platform name is required.';
    } else if (trimmedName.length > 100) {
      this.validationErrors.platformName =
        'Platform name cannot exceed 100 characters.';
    }

    const threshold = Number(this.lowStockThreshold);
    if (!Number.isInteger(threshold) || threshold < 0) {
      this.validationErrors.lowStockThreshold =
        'Low-stock threshold must be a whole number of zero or greater.';
    }

    if (!['KES', 'USD', 'EUR', 'GBP'].includes(this.currency)) {
      this.validationErrors.currency = 'Please select a supported currency.';
    }

    if (Object.keys(this.validationErrors).length > 0) {
      this.saveError = 'Fix the highlighted fields before saving.';
      return;
    }

    const payload: PlatformSettings = {
      platformName: trimmedName,
      currency: this.currency,
      timezone: this.timezone,
      lowStockThreshold: threshold,
      emailNotifications: this.emailNotifications,
      systemNotifications: this.systemNotifications
    };

    this.isSaving = true;

    this.http
      .put<PlatformSettings>(this.apiUrl, payload)
      .pipe(
        finalize(() => {
          this.isSaving = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: savedSettings => {
          this.applySettings(savedSettings);
          this.originalSettings = { ...savedSettings };
          this.lastUpdatedAt = savedSettings.updatedAt ?? new Date().toISOString();
          this.hasLoadedSettings = true;
          this.saveSuccess = 'Platform settings saved successfully.';
          this.toastService?.success('Platform settings updated.', 'Settings Saved');
        },
        error: (error: HttpErrorResponse) => {
          console.error('Failed to save platform settings:', error);
          this.saveError = this.getErrorMessage(
            error,
            'Could not save settings. Please try again.'
          );
          this.toastService?.error(this.saveError, 'Save Failed');
        }
      });
  }

  resetSettings(): void {
    if (this.isSaving || this.isLoading) {
      return;
    }

    this.saveError = '';
    this.saveSuccess = '';
    this.validationErrors = {};
    this.applySettings(this.originalSettings);
    this.toastService?.info('Reverted unsaved changes.', 'Settings Reset');
  }

  signOut(): void {
    this.authService?.logout();
  }

  private loadProfile(): void {
    this.currentUser = this.authService?.getCurrentUser() ?? null;
    if (!this.authService || typeof this.authService.getProfile !== 'function') {
      return;
    }
    if (!this.authService.getToken?.()) {
      return;
    }

    this.authService
      .getProfile()
      .pipe(catchError(() => of(null)))
      .subscribe(profile => {
        if (!profile) {
          return;
        }
        this.currentUser = {
          id: profile.id,
          name: profile.fullName,
          email: profile.email,
          phone: profile.phoneNumber,
          role: profile.role,
          organizationId: profile.organizationId,
          organizationName: profile.organizationName,
          organizationType: profile.organizationType,
          phoneVerified: profile.phoneVerified,
          emailVerified: profile.emailVerified,
          status: (profile.status as User['status']) ?? 'ACTIVE'
        };
        this.cdr.markForCheck();
      });
  }

  private applySettings(settings: PlatformSettings): void {
    this.platformName = settings.platformName ?? this.defaults.platformName;
    this.currency = settings.currency ?? this.defaults.currency;
    this.timezone = settings.timezone ?? this.defaults.timezone;
    this.lowStockThreshold =
      settings.lowStockThreshold ?? this.defaults.lowStockThreshold;
    this.emailNotifications =
      settings.emailNotifications ?? this.defaults.emailNotifications;
    this.systemNotifications =
      settings.systemNotifications ?? this.defaults.systemNotifications;
  }

  private getErrorMessage(
    error: HttpErrorResponse,
    fallback: string
  ): string {
    const message = error.error?.message || error.error?.error;

    if (typeof message === 'string' && message.trim()) {
      return message;
    }

    if (error.status === 401 || error.status === 403) {
      return 'You are not authorized to manage platform settings. Please check your account permissions.';
    }

    if (error.status === 0) {
      return 'Cannot reach the backend. Check that the API server is running.';
    }

    if (error.status === 404) {
      return 'The backend settings endpoint is not configured yet. Showing local defaults.';
    }

    return fallback;
  }
}

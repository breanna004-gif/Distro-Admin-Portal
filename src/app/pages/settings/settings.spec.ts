import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { BehaviorSubject, of } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../services/auth';
import { ThemeService } from '../../services/theme';
import { ToastService } from '../../services/toast.service';
import { Settings } from './settings';

describe('Settings', () => {
  let component: Settings;
  let fixture: ComponentFixture<Settings>;
  let httpTesting: HttpTestingController;
  let isDarkSubject: BehaviorSubject<boolean>;
  let setLightMode: ReturnType<typeof vi.fn>;
  let setDarkMode: ReturnType<typeof vi.fn>;
  let toastSuccess: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    isDarkSubject = new BehaviorSubject<boolean>(true);
    setLightMode = vi.fn(() => isDarkSubject.next(false));
    setDarkMode = vi.fn(() => isDarkSubject.next(true));
    toastSuccess = vi.fn();

    await TestBed.configureTestingModule({
      imports: [Settings],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            getToken: () => 'token',
            getCurrentUser: () => ({
              id: 'admin-1',
              name: 'Super Admin',
              email: 'admin@mydistro.co.ke',
              role: 'SUPER_ADMIN',
              emailVerified: true,
              phoneVerified: true
            }),
            getProfile: () => of(null),
            logout: vi.fn()
          }
        },
        {
          provide: ThemeService,
          useValue: {
            isDarkMode: () => isDarkSubject.value,
            isDark$: isDarkSubject.asObservable(),
            setLightMode,
            setDarkMode
          }
        },
        {
          provide: ToastService,
          useValue: {
            success: toastSuccess,
            error: vi.fn(),
            info: vi.fn()
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Settings);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('loads settings, validates inline, saves updates, and switches theme', () => {
    const getReq = httpTesting.expectOne('/api/v1/settings');
    getReq.flush({
      platformName: 'MyDistro',
      currency: 'KES',
      timezone: 'Africa/Nairobi',
      lowStockThreshold: 12,
      emailNotifications: true,
      systemNotifications: true
    });

    expect(component.lowStockThreshold).toBe(12);
    expect(component.hasUnsavedChanges).toBe(false);

    component.platformName = '';
    component.saveSettings();
    expect(component.validationErrors.platformName).toContain('required');
    expect(component.saveError).toContain('Fix the highlighted fields');

    component.platformName = 'MyDistro Kenya';
    component.lowStockThreshold = 15;
    expect(component.hasUnsavedChanges).toBe(true);

    component.saveSettings();
    const putReq = httpTesting.expectOne('/api/v1/settings');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.platformName).toBe('MyDistro Kenya');
    putReq.flush({
      ...putReq.request.body,
      updatedAt: '2026-12-01T12:00:00Z'
    });

    expect(component.saveSuccess).toContain('saved');
    expect(component.hasUnsavedChanges).toBe(false);
    expect(toastSuccess).toHaveBeenCalled();

    component.setTheme('light');
    expect(setLightMode).toHaveBeenCalled();
    expect(component.isDarkMode).toBe(false);
  });

  it('recovers gracefully with inline notice when settings endpoint returns 404', () => {
    const getReq = httpTesting.expectOne('/api/v1/settings');
    getReq.flush(null, { status: 404, statusText: 'Not Found' });

    expect(component.isLoading).toBe(false);
    expect(component.loadError).toContain('not configured');
    expect(component.platformName).toBe('MyDistro');
  });
});

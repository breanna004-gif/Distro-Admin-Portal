import { TestBed, ComponentFixture } from '@angular/core/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { signal } from '@angular/core';
import { OfflineBanner } from './offline-banner';
import { ConnectivityService } from '../../../services/connectivity.service';

describe('OfflineBanner', () => {
  let component: OfflineBanner;
  let fixture: ComponentFixture<OfflineBanner>;
  let isOnlineSignal = signal<boolean>(false);
  let checkSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    isOnlineSignal = signal<boolean>(false);
    checkSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [OfflineBanner],
      providers: [
        {
          provide: ConnectivityService,
          useValue: {
            isOnline: isOnlineSignal.asReadonly(),
            checkConnectivity: checkSpy
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OfflineBanner);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('displays banner when offline', () => {
    expect(component.isOffline).toBe(true);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.offline-banner')).toBeTruthy();
    expect(el.textContent).toContain('Offline Mode');
  });

  it('hides banner when online', () => {
    isOnlineSignal.set(true);
    fixture.detectChanges();

    expect(component.isOffline).toBe(false);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.offline-banner')).toBeNull();
  });

  it('triggers connection check on button click', () => {
    const el = fixture.nativeElement as HTMLElement;
    const retryBtn = el.querySelector('.retry-btn') as HTMLButtonElement;
    expect(retryBtn).toBeTruthy();

    retryBtn.click();
    expect(checkSpy).toHaveBeenCalled();
  });
});

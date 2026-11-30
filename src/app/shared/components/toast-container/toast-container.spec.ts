import { TestBed, ComponentFixture } from '@angular/core/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { signal } from '@angular/core';
import { ToastContainer } from './toast-container';
import { ToastService } from '../../../services/toast.service';
import { Toast } from '../../../models/toast.model';

describe('ToastContainer', () => {
  let component: ToastContainer;
  let fixture: ComponentFixture<ToastContainer>;
  let toastsSignal = signal<Toast[]>([]);
  let dismissSpy: ReturnType<typeof vi.fn>;

  const mockToast: Toast = {
    id: 't-1',
    type: 'success',
    title: 'Success!',
    message: 'Record updated.',
    timestamp: Date.now()
  };

  beforeEach(async () => {
    toastsSignal = signal<Toast[]>([mockToast]);
    dismissSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [ToastContainer],
      providers: [
        {
          provide: ToastService,
          useValue: {
            toasts: toastsSignal.asReadonly(),
            dismiss: dismissSpy
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ToastContainer);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders active toasts from ToastService', () => {
    expect(component.toasts.length).toBe(1);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Success!');
    expect(el.textContent).toContain('Record updated.');
  });

  it('calls dismiss on close button click', () => {
    const el = fixture.nativeElement as HTMLElement;
    const closeBtn = el.querySelector('.toast-close') as HTMLButtonElement;
    expect(closeBtn).toBeTruthy();

    closeBtn.click();
    expect(dismissSpy).toHaveBeenCalledWith('t-1');
  });
});

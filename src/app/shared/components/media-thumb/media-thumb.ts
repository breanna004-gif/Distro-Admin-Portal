import {
  ChangeDetectorRef,
  Component,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  inject
} from '@angular/core';
import { Subscription } from 'rxjs';
import { MediaService } from '../../../services/media.service';

@Component({
  selector: 'app-media-thumb',
  standalone: true,
  template: `
    <div
      class="media-thumb"
      [class.size-sm]="size === 'sm'"
      [class.size-md]="size === 'md'"
      [class.size-lg]="size === 'lg'"
      [class.size-xl]="size === 'xl'"
      [class.variant-vehicle]="variant === 'vehicle'"
    >
      @if (resolvedSrc && !hasError) {
        <img
          [src]="resolvedSrc"
          [alt]="alt"
          loading="lazy"
          (error)="onImageError()"
        />
      } @else if (variant === 'vehicle') {
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h11v11H3z"></path>
          <path d="M14 10h4l3 3v4h-7z"></path>
          <circle cx="7.5" cy="19" r="2"></circle>
          <circle cx="18" cy="19" r="2"></circle>
        </svg>
      } @else {
        <span>{{ displayFallback }}</span>
      }
    </div>
  `,
  styles: [`
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }

    .media-thumb {
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      border: 1px solid rgba(37, 99, 235, 0.25);
      background: rgba(37, 99, 235, 0.14);
      color: var(--primary, #2563eb);
      font-weight: 750;
      user-select: none;
    }

    .media-thumb.variant-vehicle {
      border-color: rgba(49, 87, 200, 0.2);
      background: #edf1ff;
      color: #3157c8;
    }

    .media-thumb.size-sm {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      font-size: 12px;
    }

    .media-thumb.size-md {
      width: 48px;
      height: 48px;
      border-radius: 11px;
      font-size: 15px;
    }

    .media-thumb.size-lg {
      width: 58px;
      height: 58px;
      border-radius: 14px;
      font-size: 20px;
    }

    .media-thumb.size-xl {
      width: 84px;
      height: 84px;
      border-radius: 14px;
      font-size: 24px;
    }

    .media-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .media-thumb svg {
      width: 56%;
      height: 56%;
    }
  `]
})
export class MediaThumb implements OnChanges, OnDestroy {
  private readonly mediaService = inject(MediaService);
  private readonly cdr = inject(ChangeDetectorRef);

  @Input() src?: string | null;
  @Input() alt = '';
  @Input() fallbackText = '?';
  @Input() size: 'sm' | 'md' | 'lg' | 'xl' = 'sm';
  @Input() variant: 'product' | 'vehicle' = 'product';

  resolvedSrc = '';
  hasError = false;
  private subscription?: Subscription;

  get displayFallback(): string {
    const text = this.fallbackText.trim();
    return text ? text.charAt(0).toUpperCase() : '?';
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ('src' in changes) {
      this.loadSrc();
    }
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  onImageError(): void {
    this.hasError = true;
    this.cdr.markForCheck();
  }

  private loadSrc(): void {
    this.subscription?.unsubscribe();
    this.hasError = false;
    this.resolvedSrc = '';

    if (!this.src?.trim()) {
      this.cdr.markForCheck();
      return;
    }

    this.subscription = this.mediaService
      .resolveImageUrl(this.src)
      .subscribe(url => {
        this.resolvedSrc = url;
        this.cdr.markForCheck();
      });
  }
}

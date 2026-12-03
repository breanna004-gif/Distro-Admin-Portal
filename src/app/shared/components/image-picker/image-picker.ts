import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  inject
} from '@angular/core';
import { MediaService } from '../../../services/media.service';
import { MediaThumb } from '../media-thumb/media-thumb';

@Component({
  selector: 'app-image-picker',
  standalone: true,
  imports: [MediaThumb],
  template: `
    <div class="image-picker" [class.compact]="compact">
      @if (label) {
        <span class="picker-label">{{ label }}</span>
      }

      <div class="picker-box">
        <app-media-thumb
          [src]="previewSrc"
          [alt]="label || 'Selected image'"
          [fallbackText]="fallbackText"
          [variant]="variant"
          [size]="compact ? 'md' : 'lg'"
        />

        <div class="picker-meta">
          <div class="picker-actions">
            <input
              #fileInput
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              [disabled]="disabled || uploading"
              (change)="onFileSelected($event)"
            />

            <button
              type="button"
              class="picker-button"
              [disabled]="disabled || uploading"
              (click)="fileInput.click()"
            >
              {{ selectedFile ? 'Change image' : (existingUrl ? 'Replace image' : 'Choose image') }}
            </button>

            @if (selectedFile) {
              <button
                type="button"
                class="clear-button"
                [disabled]="disabled || uploading"
                (click)="clearSelection()"
              >
                Remove
              </button>
            }
          </div>

          <p class="picker-caption">
            @if (selectedFile) {
              {{ selectedFile.name }} ({{ formatSize(selectedFile.size) }})
            } @else {
              {{ hint }}
            }
          </p>

          @if (validationError) {
            <p class="picker-error" role="alert">{{ validationError }}</p>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .image-picker {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .picker-label {
      color: var(--text-primary);
      font-size: 11px;
      font-weight: 650;
    }

    .picker-box {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px;
      border: 1px dashed var(--border, #dce2ec);
      border-radius: 10px;
      background: var(--soft-background, #f8fafc);
    }

    .image-picker.compact .picker-box {
      padding: 10px 12px;
      gap: 12px;
    }

    .picker-meta {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .picker-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .picker-actions input[type='file'] {
      display: none;
    }

    .picker-button,
    .clear-button {
      height: 32px;
      padding: 0 12px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 650;
      font-family: inherit;
      cursor: pointer;
      transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
    }

    .picker-button {
      border: 1px solid color-mix(in srgb, var(--primary, #2563eb) 35%, var(--border, #dce2ec));
      background: color-mix(in srgb, var(--primary, #2563eb) 10%, var(--card-background, #fff));
      color: var(--primary, #2563eb);
    }

    .picker-button:hover:not(:disabled) {
      background: color-mix(in srgb, var(--primary, #2563eb) 16%, var(--card-background, #fff));
    }

    .clear-button {
      border: 1px solid var(--border, #dce2ec);
      background: var(--card-background, #fff);
      color: var(--text-secondary, #64748b);
    }

    .clear-button:hover:not(:disabled) {
      color: var(--danger, #dc2626);
      border-color: color-mix(in srgb, var(--danger, #dc2626) 35%, var(--border, #dce2ec));
    }

    .picker-button:disabled,
    .clear-button:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .picker-caption {
      margin: 0;
      color: var(--text-muted, #94a3b8);
      font-size: 10px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .picker-error {
      margin: 0;
      color: var(--danger, #dc2626);
      font-size: 11px;
      font-weight: 600;
    }
  `]
})
export class ImagePicker implements OnChanges, OnDestroy {
  private readonly mediaService = inject(MediaService);
  private readonly cdr = inject(ChangeDetectorRef);

  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;

  @Input() label = 'Image';
  @Input() hint = 'PNG, JPG, WEBP, or GIF up to 5 MB';
  @Input() existingUrl?: string | null;
  @Input() selectedFile: File | null = null;
  @Input() fallbackText = '?';
  @Input() variant: 'product' | 'vehicle' = 'product';
  @Input() disabled = false;
  @Input() uploading = false;
  @Input() compact = false;

  @Output() fileChange = new EventEmitter<File | null>();

  validationError = '';
  private objectPreviewUrl = '';

  get previewSrc(): string | null {
    return this.objectPreviewUrl || this.existingUrl || null;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ('selectedFile' in changes && !this.selectedFile) {
      this.revokePreview();
      if (this.fileInput?.nativeElement) {
        this.fileInput.nativeElement.value = '';
      }
    }
  }

  ngOnDestroy(): void {
    this.revokePreview();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    if (!file) {
      return;
    }

    const error = this.mediaService.validateImageFile(file);
    if (error) {
      this.validationError = error;
      input.value = '';
      this.cdr.markForCheck();
      return;
    }

    this.validationError = '';
    this.revokePreview();
    this.objectPreviewUrl = URL.createObjectURL(file);
    this.selectedFile = file;
    this.fileChange.emit(file);
    this.cdr.markForCheck();
  }

  clearSelection(): void {
    this.validationError = '';
    this.revokePreview();
    this.selectedFile = null;
    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.value = '';
    }
    this.fileChange.emit(null);
    this.cdr.markForCheck();
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private revokePreview(): void {
    if (this.objectPreviewUrl) {
      URL.revokeObjectURL(this.objectPreviewUrl);
      this.objectPreviewUrl = '';
    }
  }
}

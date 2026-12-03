import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';

import { API_BASE_URL, USE_API_PROXY } from '../system/system.config';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

@Injectable({
  providedIn: 'root'
})
export class MediaService {
  private readonly http = inject(HttpClient);
  private readonly objectUrlCache = new Map<string, string>();
  private readonly inflightRequests = new Map<string, Observable<string>>();

  validateImageFile(file: File): string | null {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return 'Select a PNG, JPG, WEBP, or GIF image.';
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return 'Image must be 5 MB or smaller.';
    }

    return null;
  }

  resolveImageUrl(path?: string | null): Observable<string> {
    const trimmed = path?.trim() ?? '';
    if (!trimmed) {
      return of('');
    }

    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
      return of(trimmed);
    }

    if (this.isExternalUrl(trimmed)) {
      return of(trimmed);
    }

    const cached = this.objectUrlCache.get(trimmed);
    if (cached) {
      return of(cached);
    }

    const pending = this.inflightRequests.get(trimmed);
    if (pending) {
      return pending;
    }

    const requestUrl = this.toRequestUrl(trimmed);
    const request$ = this.http
      .get(requestUrl, {
        headers: new HttpHeaders({
          'X-Skip-Global-Error-Toast': '1'
        }),
        responseType: 'blob'
      })
      .pipe(
        map(blob => {
          if (
            !blob ||
            blob.size === 0 ||
            blob.type.includes('json') ||
            blob.type.startsWith('text/')
          ) {
            return '';
          }

          const objectUrl = URL.createObjectURL(blob);
          this.objectUrlCache.set(trimmed, objectUrl);
          return objectUrl;
        }),
        catchError(() => of('')),
        shareReplay(1)
      );

    this.inflightRequests.set(trimmed, request$);
    request$.subscribe({
      next: () => this.inflightRequests.delete(trimmed),
      error: () => this.inflightRequests.delete(trimmed)
    });

    return request$;
  }

  uploadImage(
    endpoint: string,
    file: File,
    fieldName: string = 'file'
  ): Observable<string | null> {
    const formData = new FormData();
    formData.append(fieldName, file, file.name);

    return this.http
      .post<unknown>(endpoint, formData)
      .pipe(map(response => this.extractImageUrl(response)));
  }

  extractImageUrl(response: unknown): string | null {
    if (typeof response === 'string') {
      const trimmed = response.trim();
      return trimmed || null;
    }

    if (typeof response !== 'object' || response === null) {
      return null;
    }

    const record = response as Record<string, unknown>;
    const candidateKeys = [
      'imageUrl',
      'url',
      'fileUrl',
      'photoUrl',
      'thumbnailUrl',
      'path',
      'image'
    ];

    for (const key of candidateKeys) {
      const value = record[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }

    if (Array.isArray(record['imageUrls'])) {
      const first = record['imageUrls'].find(
        (entry): entry is string => typeof entry === 'string' && !!entry.trim()
      );
      if (first) {
        return first.trim();
      }
    }

    if (typeof record['data'] === 'object' && record['data'] !== null) {
      return this.extractImageUrl(record['data']);
    }

    return null;
  }

  invalidate(path?: string | null): void {
    const trimmed = path?.trim();
    if (!trimmed) {
      return;
    }

    const existing = this.objectUrlCache.get(trimmed);
    if (existing) {
      URL.revokeObjectURL(existing);
      this.objectUrlCache.delete(trimmed);
    }
    this.inflightRequests.delete(trimmed);
  }

  private isExternalUrl(url: string): boolean {
    if (!/^https?:\/\//i.test(url)) {
      return false;
    }

    try {
      const targetOrigin = new URL(url).origin;
      const apiOrigin = new URL(API_BASE_URL).origin;
      return targetOrigin !== apiOrigin;
    } catch {
      return false;
    }
  }

  private toRequestUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) {
      return path;
    }

    if (path.startsWith('/api/') || path === '/api') {
      return path;
    }

    if (path.startsWith('/')) {
      return new URL(path, API_BASE_URL).href;
    }

    return path;
  }
}

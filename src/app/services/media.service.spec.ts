import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';

import { MediaService } from './media.service';

describe('MediaService', () => {
  let service: MediaService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(MediaService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('validates image MIME type and max size', () => {
    const valid = new File(['abc'], 'photo.png', { type: 'image/png' });
    const badType = new File(['abc'], 'doc.pdf', { type: 'application/pdf' });
    const tooBig = new File([new Uint8Array(6 * 1024 * 1024)], 'huge.jpg', {
      type: 'image/jpeg'
    });

    expect(service.validateImageFile(valid)).toBeNull();
    expect(service.validateImageFile(badType)).toContain('PNG, JPG, WEBP, or GIF');
    expect(service.validateImageFile(tooBig)).toContain('5 MB');
  });

  it('passes through external URLs without an authenticated fetch', () => {
    let resolved = '';

    service
      .resolveImageUrl('https://cdn.example.com/products/cement.jpg')
      .subscribe(url => {
        resolved = url;
      });

    expect(resolved).toBe('https://cdn.example.com/products/cement.jpg');
  });

  it('uploads an image via multipart FormData and extracts imageUrl', () => {
    const file = new File(['img'], 'truck.webp', { type: 'image/webp' });
    let uploadedUrl: string | null | undefined;

    service.uploadImage('/api/v1/vehicles/v-1/image', file).subscribe(url => {
      uploadedUrl = url;
    });

    const request = httpTesting.expectOne('/api/v1/vehicles/v-1/image');
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(true);
    const uploadedEntry = (request.request.body as FormData).get('file');
    expect(uploadedEntry instanceof File).toBe(true);
    expect((uploadedEntry as File).name).toBe('truck.webp');

    request.flush({ imageUrl: '/api/v1/files/truck.webp' });

    expect(uploadedUrl).toBe('/api/v1/files/truck.webp');
  });
});

import { TestBed } from '@angular/core/testing';
import {
  provideHttpClient
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';

import { InventoryService } from './inventory';

describe('InventoryService', () => {
  let service: InventoryService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(InventoryService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('sums quantityOnHand values from the admin stock endpoint', () => {
    let totalStockUnits: number | undefined;

    service.getTotalStockUnits().subscribe(total => {
      totalStockUnits = total;
    });

    const request = httpTesting.expectOne('/api/admin/stock');
    expect(request.request.method).toBe('GET');
    request.flush([
      { id: 'stock-1', quantityOnHand: 10 },
      { id: 'stock-2', quantityOnHand: 7 }
    ]);

    expect(totalStockUnits).toBe(17);
  });

  it('sums stock quantities from a wrapped API collection response', () => {
    let totalStockUnits: number | undefined;

    service.getTotalStockUnits().subscribe(total => {
      totalStockUnits = total;
    });

    const request = httpTesting.expectOne('/api/admin/stock');
    request.flush({
      data: {
        content: [
          { id: 'stock-1', quantityOnHand: 10 },
          { id: 'stock-2', quantityOnHand: 7 }
        ]
      }
    });

    expect(totalStockUnits).toBe(17);
  });

  it('reports an invalid stock response instead of reducing a non-array value', () => {
    let error: unknown;

    service.getTotalStockUnits().subscribe({
      error: responseError => {
        error = responseError;
      }
    });

    const request = httpTesting.expectOne('/api/admin/stock');
    request.flush({ message: 'Unexpected response' });

    expect(error).toBeInstanceOf(TypeError);
    expect((error as Error).message).toContain(
      'unsupported collection response'
    );
  });

  it('maps imageUrl on inventory items and uploads inventory images', () => {
    let imageUrl: string | null | undefined;

    service.getInventoryItem('stock-9').subscribe(item => {
      imageUrl = item.imageUrl;
    });

    const getReq = httpTesting.expectOne('/api/admin/stock/stock-9');
    getReq.flush({
      id: 'stock-9',
      name: 'Maize Flour',
      sku: 'MF-09',
      quantityOnHand: 25,
      imageUrl: '/api/v1/files/maize.png'
    });
    expect(imageUrl).toBe('/api/v1/files/maize.png');

    const file = new File(['img'], 'maize.png', { type: 'image/png' });
    let uploaded: string | null | undefined;
    service.uploadInventoryImage('stock-9', file).subscribe(url => {
      uploaded = url;
    });

    const uploadReq = httpTesting.expectOne('/api/admin/stock/stock-9/image');
    expect(uploadReq.request.method).toBe('POST');
    expect(uploadReq.request.body instanceof FormData).toBe(true);
    uploadReq.flush({ imageUrl: '/api/v1/files/maize-v2.png' });
    expect(uploaded).toBe('/api/v1/files/maize-v2.png');
  });
});

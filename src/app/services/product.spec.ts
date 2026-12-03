import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';

import { ProductService } from './product';

describe('ProductService categories', () => {
  let service: ProductService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(ProductService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('loads categories from the shared product categories endpoint', () => {
    let categories: string[] | undefined;

    service.getCategories().subscribe(result => {
      categories = result;
    });

    const request = httpTesting.expectOne('/api/v1/products/categories');
    expect(request.request.method).toBe('GET');
    request.flush(['Food', 'Equipment']);

    expect(categories).toEqual(['Food', 'Equipment']);
  });

  it('filters product requests by category on the server', () => {
    service.getProducts(0, 20, '', 'Safety Equipment').subscribe();

    const request = httpTesting.expectOne(
      request => request.url === '/api/v1/products' &&
        request.params.get('category') === 'Safety Equipment'
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      content: [],
      totalElements: 0,
      totalPages: 0
    });
  });

  it('maps alternate product-stat field names used by the backend', () => {
    let stats:
      | {
          totalProducts: number;
          activeProducts: number;
          pendingProducts: number;
          categories: number;
        }
      | undefined;

    service.getProductStats().subscribe(result => {
      stats = result;
    });

    const request = httpTesting.expectOne('/api/v1/products/stats');
    request.flush({
      totalStockItems: 42,
      activeProductCount: 30,
      pendingProductCount: 5,
      categories: 4
    });

    expect(stats).toEqual({
      totalProducts: 42,
      activeProducts: 30,
      inactiveProducts: 0,
      pendingProducts: 5,
      categories: 4
    });
  });

  it('creates, renames, and deactivates global categories', () => {
    service.createCategory('Food').subscribe();
    const createRequest = httpTesting.expectOne(
      '/api/v1/products/categories'
    );
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({ name: 'Food' });
    createRequest.flush(null);

    service.renameCategory('Old Category', 'New Category').subscribe();
    const renameRequest = httpTesting.expectOne(
      '/api/v1/products/categories/Old%20Category'
    );
    expect(renameRequest.request.method).toBe('PUT');
    expect(renameRequest.request.body).toEqual({ name: 'New Category' });
    renameRequest.flush(null);

    service.deactivateCategory('New Category').subscribe();
    const deactivateRequest = httpTesting.expectOne(
      '/api/v1/products/categories/New%20Category'
    );
    expect(deactivateRequest.request.method).toBe('DELETE');
    deactivateRequest.flush(null);
  });

  it('approves a pending product through the approval endpoint', () => {
    service.updateProductApproval('product-1', 'APPROVED').subscribe();

    const request = httpTesting.expectOne(
      '/api/v1/products/product-1/approval'
    );
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'APPROVED' });
    request.flush({
      id: 'product-1',
      name: 'Cement',
      sku: 'CEM-001',
      category: 'Construction',
      approvalStatus: 'APPROVED',
      active: true
    });
  });

  it('maps imageUrl from backend products and uploads product images', () => {
    let productImageUrl: string | null | undefined;

    service.getProduct('product-2').subscribe(product => {
      productImageUrl = product.imageUrl;
    });

    const getReq = httpTesting.expectOne('/api/v1/products/product-2');
    getReq.flush({
      id: 'product-2',
      name: 'Steel Rod',
      sku: 'STL-002',
      category: 'Construction',
      imageUrl: '/api/v1/files/steel.png'
    });
    expect(productImageUrl).toBe('/api/v1/files/steel.png');

    const file = new File(['img'], 'steel.png', { type: 'image/png' });
    let uploaded: string | null | undefined;
    service.uploadProductImage('product-2', file).subscribe(url => {
      uploaded = url;
    });

    const uploadReq = httpTesting.expectOne('/api/v1/products/product-2/image');
    expect(uploadReq.request.method).toBe('POST');
    expect(uploadReq.request.body instanceof FormData).toBe(true);
    uploadReq.flush({ imageUrl: '/api/v1/files/steel-new.png' });
    expect(uploaded).toBe('/api/v1/files/steel-new.png');
  });
});

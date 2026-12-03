import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize, timeout } from 'rxjs';

import {
  ProductService,
  Product,
  ProductStats,
  CreateProductRequest
} from '../../services/product';

import {
  OrganizationService,
  Organization
} from '../../services/organization';
import { AuthService } from '../../services/auth';
import { MediaService } from '../../services/media.service';
import { MediaThumb } from '../../shared/components/media-thumb/media-thumb';
import { ImagePicker } from '../../shared/components/image-picker/image-picker';

@Component({
  selector: 'app-products',
  imports: [FormsModule, DecimalPipe, MediaThumb, ImagePicker],
  templateUrl: './products.html',
  styleUrl: './products.css'
})
export class Products implements OnInit {

  private productService = inject(ProductService);
  private organizationService = inject(OrganizationService);
  private changeDetectorRef = inject(ChangeDetectorRef);
  private authService = inject(AuthService);
  private mediaService = inject(MediaService);

  get isPlatformAdmin(): boolean {
    return this.authService.isPlatformAdmin();
  }

  get currentUserOrganizationId(): string | null {
    return this.authService.getOrganizationId();
  }

  productStats: ProductStats = {
    totalProducts: 0,
    activeProducts: 0,
    inactiveProducts: 0,
    pendingProducts: 0,
    categories: 0
  };

  products: Product[] = [];
  categories: string[] = [];
  organizations: Organization[] = [];

  loading = false;
  loadingCategories = false;
  loadingOrganizations = false;

  errorMessage = '';
  categoriesError = '';
  imageNotice = '';

  searchTerm = '';
  currentPage = 0;
  pageSize = 20;

  totalElements = 0;
  totalPages = 1;

  showAddProductModal = false;
  savingProduct = false;
  addProductError = '';
  selectedImageFile: File | null = null;

  newProduct = {
    name: '',
    sku: '',
    category: '',
    organizationId: '',
    description: '',
    unitPrice: 0,
    stockQuantity: 0
  };

  showViewProductModal = false;
  selectedProduct: Product | null = null;

  loadingProduct = false;
  viewProductError = '';
  approvingProduct = false;
  approvalActionError = '';
  approvalActionSuccess = '';
  viewImageFile: File | null = null;
  uploadingProductImage = false;
  imageUploadError = '';
  imageUploadSuccess = '';

  private searchTimer?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.loadProducts();
    this.loadCategories();
    this.loadProductStats();
    this.loadOrganizations();
  }

  loadCategories(): void {
    this.loadingCategories = true;
    this.categoriesError = '';

    this.productService
      .getCategories()
      .pipe(
        timeout({ first: 10000 }),
        finalize(() => {
          this.loadingCategories = false;
          this.changeDetectorRef.markForCheck();
        })
      )
      .subscribe({
        next: categories => {
          this.categories = [...new Set(
            categories.map(category => category.trim()).filter(Boolean)
          )].sort((a, b) => a.localeCompare(b));

          this.changeDetectorRef.markForCheck();
        },
        error: error => {
          console.error('Failed to load product categories:', error);
          this.categoriesError =
            'Unable to load categories. Product categories may be temporarily unavailable.';
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  loadProducts(): void {

    this.loading = true;
    this.errorMessage = '';

    this.productService
      .getProducts(
        this.currentPage,
        this.pageSize,
        this.searchTerm
      )
      .pipe(
        timeout({ first: 10000 }),
        finalize(() => {
          this.loading = false;
          this.changeDetectorRef.markForCheck();
        })
      )
      .subscribe({

        next: response => {

          this.products = response.content ?? [];

          this.totalElements =
            response.totalElements;

          this.totalPages =
            response.totalPages || 1;
          if (this.totalElements > 0) {
            this.productStats = {
              ...this.productStats,
              totalProducts: this.totalElements
            };
          }
          this.changeDetectorRef.markForCheck();
        },

        error: error => {

          console.error(
            'Failed to load products:',
            error
          );

          this.errorMessage =
            error?.name === 'TimeoutError'
              ? 'Loading products took too long. Please try again.'
              : 'Unable to load products. Please try again.';
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  loadProductStats(): void {

    this.productService
      .getProductStats()
      .pipe(
        timeout({ first: 10000 })
      )
      .subscribe({

        next: stats => {
          this.productStats = stats;
          this.changeDetectorRef.markForCheck();
        },

        error: error => {
          console.error(
            'Failed to load product statistics:',
            error
          );
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  loadOrganizations(): void {

    this.loadingOrganizations = true;

    this.organizationService
      .getBusinessOrganizations()
      .pipe(
        timeout({ first: 10000 }),

        finalize(() => {
          this.loadingOrganizations = false;
          this.changeDetectorRef.markForCheck();
        })
      )
      .subscribe({

        next: organizations => {
          this.organizations = organizations;
          this.changeDetectorRef.markForCheck();
        },

        error: error => {

          console.error(
            'Failed to load organizations:',
            error
          );
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  searchProducts(): void {

    this.currentPage = 0;

    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }

    this.searchTimer = setTimeout(() => {
      this.loadProducts();
    }, 350);
  }

  nextPage(): void {

    if (
      this.currentPage <
      this.totalPages - 1
    ) {

      this.currentPage++;

      this.loadProducts();
    }
  }

  previousPage(): void {

    if (this.currentPage > 0) {

      this.currentPage--;

      this.loadProducts();
    }
  }

  openAddProductModal(): void {

    this.addProductError = '';
    this.imageNotice = '';
    this.selectedImageFile = null;

    this.newProduct = {
      name: '',
      sku: '',
      category: this.categories[0] ?? '',
      organizationId: (!this.isPlatformAdmin && this.currentUserOrganizationId)
        ? this.currentUserOrganizationId
        : '',
      description: '',
      unitPrice: 0,
      stockQuantity: 0
    };

    this.showAddProductModal = true;

    if (
      !this.organizations.length &&
      !this.loadingOrganizations
    ) {
      this.loadOrganizations();
    }
  }

  closeAddProductModal(): void {

    if (this.savingProduct) {
      return;
    }

    this.showAddProductModal = false;
    this.addProductError = '';
    this.selectedImageFile = null;
  }

  saveProduct(): void {

    this.addProductError = '';

    const name =
      this.newProduct.name.trim();

    const sku =
      this.newProduct.sku.trim();

    const description =
      this.newProduct.description.trim();

    if (
      !name ||
      !sku ||
      !this.newProduct.category ||
      !this.categories.includes(this.newProduct.category)
    ) {

      this.addProductError =
        'Please fill in all required fields and select a valid category.';

      return;
    }

    if (this.newProduct.unitPrice < 0) {

      this.addProductError =
        'Unit price cannot be negative.';

      return;
    }

    if (this.newProduct.stockQuantity < 0) {

      this.addProductError =
        'Stock quantity cannot be negative.';

      return;
    }

    if (!this.newProduct.organizationId) {

      this.addProductError =
        'Please select an organization.';

      return;
    }

    const payload: CreateProductRequest = {

      name,

      sku,

      category:
        this.newProduct.category,

      organizationId:
        this.newProduct.organizationId,

      description:
        description || undefined,

      unitPrice:
        this.newProduct.unitPrice,

      quantityOnHand:
        this.newProduct.stockQuantity,

      reorderThreshold: 0,

      active: false,

      approvalStatus: 'PENDING'
    };

    this.savingProduct = true;
    const imageFile = this.selectedImageFile;

    this.productService
      .createProduct(payload)
      .pipe(
        timeout({ first: 10000 })
      )
      .subscribe({

        next: product => {
          if (!imageFile) {
            this.finishProductSave();
            return;
          }

          this.productService
            .uploadProductImage(product.id, imageFile)
            .pipe(timeout({ first: 15000 }))
            .subscribe({
              next: () => {
                this.finishProductSave();
              },
              error: error => {
                console.error('Failed to upload product image:', error);
                this.finishProductSave(
                  'Product created, but the image could not be uploaded yet. You can add it from product details once the backend upload endpoint is connected.'
                );
              }
            });
        },

        error: error => {
          this.savingProduct = false;

          console.error(
            'Failed to create product:',
            error
          );

          this.addProductError =
            error?.name === 'TimeoutError'
              ? 'Product creation timed out. Please check the backend and try again.'
              : error?.error?.message ||
                error?.error?.error ||
                'Unable to create product. Please try again.';
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  private finishProductSave(notice = ''): void {
    this.savingProduct = false;
    this.selectedImageFile = null;
    this.showAddProductModal = false;
    this.imageNotice = notice;
    this.loadProducts();
    this.loadProductStats();
    this.changeDetectorRef.markForCheck();
  }

  viewProduct(productId: string): void {

    this.viewProductError = '';
    this.approvalActionError = '';
    this.approvalActionSuccess = '';
    this.imageUploadError = '';
    this.imageUploadSuccess = '';
    this.viewImageFile = null;
    this.selectedProduct = null;

    this.loadingProduct = true;
    this.showViewProductModal = true;

    this.productService
      .getProduct(productId)
      .pipe(

        timeout({ first: 10000 }),

        finalize(() => {
          this.loadingProduct = false;
          this.changeDetectorRef.markForCheck();
        })
      )
      .subscribe({

        next: product => {
          this.selectedProduct = product;
          this.changeDetectorRef.markForCheck();
        },

        error: error => {

          console.error(
            'Failed to load product:',
            error
          );

          this.viewProductError =
            error?.name === 'TimeoutError'
              ? 'Loading product details took too long.'
              : error?.error?.message ||
                'Unable to load product details. Please try again.';
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  closeViewProductModal(): void {

    if (this.loadingProduct || this.approvingProduct || this.uploadingProductImage) {
      return;
    }

    this.showViewProductModal = false;
    this.selectedProduct = null;
    this.viewProductError = '';
    this.approvalActionError = '';
    this.approvalActionSuccess = '';
    this.viewImageFile = null;
    this.imageUploadError = '';
    this.imageUploadSuccess = '';
  }

  uploadSelectedProductImage(): void {
    const product = this.selectedProduct;
    const file = this.viewImageFile;

    if (!product || !file || this.uploadingProductImage) {
      return;
    }

    this.uploadingProductImage = true;
    this.imageUploadError = '';
    this.imageUploadSuccess = '';

    this.productService
      .uploadProductImage(product.id, file)
      .pipe(
        timeout({ first: 15000 }),
        finalize(() => {
          this.uploadingProductImage = false;
          this.changeDetectorRef.markForCheck();
        })
      )
      .subscribe({
        next: uploadedUrl => {
          this.mediaService.invalidate(product.imageUrl);
          const nextImageUrl = uploadedUrl ?? product.imageUrl ?? null;
          this.selectedProduct = {
            ...product,
            imageUrl: nextImageUrl
          };
          this.products = this.products.map(item =>
            item.id === product.id
              ? { ...item, imageUrl: nextImageUrl }
              : item
          );
          this.viewImageFile = null;
          this.imageUploadSuccess = 'Product image saved successfully.';
          this.loadProducts();
          this.changeDetectorRef.markForCheck();
        },
        error: error => {
          this.imageUploadError =
            error?.name === 'TimeoutError'
              ? 'Image upload timed out. Please try again.'
              : error?.error?.message ||
                error?.error?.error ||
                'Unable to upload product image. Please try again.';
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  updateProductApproval(
    status: 'APPROVED' | 'REJECTED'
  ): void {
    const product = this.selectedProduct;
    if (!product || this.approvingProduct) {
      return;
    }

    if (
      product.approvalStatus !== 'PENDING'
      && product.status !== 'PENDING'
    ) {
      this.approvalActionError =
        'This product has already been reviewed.';
      return;
    }

    this.approvingProduct = true;
    this.approvalActionError = '';
    this.approvalActionSuccess = '';

    this.productService
      .updateProductApproval(product.id, status)
      .pipe(timeout({ first: 10000 }))
      .subscribe({
        next: updatedProduct => {
          this.approvingProduct = false;
          this.selectedProduct = updatedProduct;
          this.products = this.products.map(item =>
            item.id === updatedProduct.id
              ? updatedProduct
              : item
          );
          this.approvalActionSuccess =
            status === 'APPROVED'
              ? 'Product approved successfully.'
              : 'Product rejected successfully.';
          this.loadProducts();
          this.loadProductStats();
          this.changeDetectorRef.markForCheck();
        },
        error: error => {
          this.approvingProduct = false;
          this.approvalActionError =
            error?.name === 'TimeoutError'
              ? 'The approval request timed out. Please try again.'
              : error?.error?.message ||
                error?.error?.error ||
                `Unable to ${status === 'APPROVED' ? 'approve' : 'reject'} this product.`;
          this.changeDetectorRef.markForCheck();
        }
      });
  }
}

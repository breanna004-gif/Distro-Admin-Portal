import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  InventoryService,
  InventoryItem
} from '../../services/inventory';
import { AuthService } from '../../services/auth';
import { MediaService } from '../../services/media.service';
import { ReportColumn, ReportRow } from '../../models/report.model';
import { ReportDownload } from '../../shared/components/report-download/report-download';
import { MediaThumb } from '../../shared/components/media-thumb/media-thumb';
import { ImagePicker } from '../../shared/components/image-picker/image-picker';

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [FormsModule, DecimalPipe, ReportDownload, MediaThumb, ImagePicker],
  templateUrl: './inventory.html',
  styleUrl: './inventory.css'
})
export class Inventory implements OnInit {
  readonly reportColumns: ReportColumn[] = [
    { key: 'productName', header: 'Product' },
    { key: 'sku', header: 'SKU' },
    { key: 'organizationName', header: 'Organization' },
    { key: 'warehouseName', header: 'Warehouse' },
    { key: 'quantity', header: 'Quantity' },
    { key: 'reservedQuantity', header: 'Reserved' },
    { key: 'availableQuantity', header: 'Available' },
    { key: 'reorderLevel', header: 'Reorder Level' },
    { key: 'unitPrice', header: 'Unit Price' },
    { key: 'status', header: 'Status' },
    { key: 'lastUpdated', header: 'Last Updated' }
  ];

  private inventoryService = inject(InventoryService);
  private changeDetectorRef = inject(ChangeDetectorRef);
  private authService = inject(AuthService);
  private mediaService = inject(MediaService);

  get isPlatformAdmin(): boolean {
    return this.authService.isPlatformAdmin();
  }

  get currentUserOrganizationName(): string | null {
    return this.authService.getCurrentUser()?.organizationName ?? null;
  }

  inventory: InventoryItem[] = [];
  filteredInventory: InventoryItem[] = [];

  get reportData(): ReportRow[] {
    return this.filteredInventory.map(item => ({
      productName: item.productName,
      sku: item.sku,
      organizationName: item.organizationName,
      warehouseName: item.warehouseName,
      quantity: item.quantity,
      reservedQuantity: item.reservedQuantity,
      availableQuantity: item.availableQuantity ??
        item.quantity - (item.reservedQuantity ?? 0),
      reorderLevel: item.reorderLevel,
      unitPrice: item.unitPrice,
      status: item.status,
      lastUpdated: item.lastUpdated
    }));
  }

  loading = false;
  errorMessage = '';
  imageNotice = '';

  searchTerm = '';

  currentPage = 0;
  pageSize = 20;
  totalElements = 0;
  totalPages = 1;

  showAddInventoryModal = false;
  savingInventory = false;
  addInventoryError = '';
  selectedImageFile: File | null = null;

  showViewInventoryModal = false;
  selectedInventory: InventoryItem | null = null;
  loadingInventory = false;
  viewInventoryError = '';
  stockAction: 'RESTOCK' | 'ADJUST' | null = null;
  stockActionQuantity = 0;
  updatingStock = false;
  stockActionError = '';
  stockActionSuccess = '';
  viewImageFile: File | null = null;
  uploadingInventoryImage = false;
  imageUploadError = '';
  imageUploadSuccess = '';

  newInventory = {
    productName: '',
    sku: '',
    organizationName: '',
    warehouseName: '',
    quantity: 0,
    reservedQuantity: 0,
    reorderLevel: 10,
    unitPrice: 0
  };

  ngOnInit(): void {
    this.loadInventory();
  }

  // ================================================================
  // LOAD INVENTORY
  // ================================================================

  loadInventory(): void {
    this.loading = true;
    this.errorMessage = '';

    this.inventoryService
      .getInventory(
        this.currentPage,
        this.pageSize,
        this.searchTerm.trim()
      )
      .subscribe({
        next: (response: any) => {
          const records: InventoryItem[] =
            Array.isArray(response)
              ? response
              : response?.content ?? [];

          this.inventory = records;
          this.filteredInventory = records;

          this.totalElements =
            response?.totalElements ??
            records.length;

          this.totalPages =
            response?.totalPages ??
            Math.max(
              1,
              Math.ceil(this.totalElements / this.pageSize)
            );

          this.loading = false;
          this.changeDetectorRef.markForCheck();
        },

        error: (error: any) => {
          console.error('Failed to load inventory:', error);

          this.inventory = [];
          this.filteredInventory = [];
          this.totalElements = 0;
          this.totalPages = 1;

          this.errorMessage =
            error?.error?.message ||
            'Unable to load inventory. Please try again.';

          this.loading = false;
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  searchInventory(): void {
    this.currentPage = 0;
    this.loadInventory();
  }

  // ================================================================
  // KPI DATA
  // ================================================================

  get totalInventoryItems(): number {
    return this.inventory.length;
  }

  get inStockCount(): number {
    return this.inventory.filter(
      item => item.status === 'IN_STOCK'
    ).length;
  }

  get lowStockCount(): number {
    return this.inventory.filter(
      item => item.status === 'LOW_STOCK'
    ).length;
  }

  get outOfStockCount(): number {
    return this.inventory.filter(
      item => item.status === 'OUT_OF_STOCK'
    ).length;
  }

  // ================================================================
  // PAGINATION
  // ================================================================

  nextPage(): void {
    if (this.currentPage < this.totalPages - 1) {
      this.currentPage++;
      this.loadInventory();
    }
  }

  previousPage(): void {
    if (this.currentPage > 0) {
      this.currentPage--;
      this.loadInventory();
    }
  }

  // ================================================================
  // ADD INVENTORY
  // ================================================================

  openAddInventoryModal(): void {
    this.addInventoryError = '';
    this.imageNotice = '';
    this.selectedImageFile = null;

    this.newInventory = {
      productName: '',
      sku: '',
      organizationName: (!this.isPlatformAdmin && this.currentUserOrganizationName)
        ? this.currentUserOrganizationName
        : '',
      warehouseName: '',
      quantity: 0,
      reservedQuantity: 0,
      reorderLevel: 10,
      unitPrice: 0
    };

    this.showAddInventoryModal = true;
  }

  closeAddInventoryModal(): void {
    if (this.savingInventory) {
      return;
    }

    this.showAddInventoryModal = false;
    this.addInventoryError = '';
    this.selectedImageFile = null;
  }

  saveInventory(): void {
    this.addInventoryError = '';

    const productName =
      this.newInventory.productName.trim();

    const sku =
      this.newInventory.sku.trim();

    const organizationName =
      this.newInventory.organizationName.trim();

    if (!productName || !sku) {
      this.addInventoryError =
        'Please enter the product name and SKU.';
      return;
    }

    if (
      this.newInventory.quantity < 0 ||
      this.newInventory.reservedQuantity < 0 ||
      this.newInventory.reorderLevel < 0 ||
      this.newInventory.unitPrice < 0
    ) {
      this.addInventoryError =
        'Inventory values cannot be negative.';
      return;
    }

    if (
      this.newInventory.reservedQuantity >
      this.newInventory.quantity
    ) {
      this.addInventoryError =
        'Reserved quantity cannot exceed total quantity.';
      return;
    }

    this.savingInventory = true;
    const imageFile = this.selectedImageFile;

    const payload: Partial<InventoryItem> = {
      productName,
      sku,
      organizationName:
        organizationName || undefined,

      warehouseName:
        this.newInventory.warehouseName || undefined,

      quantity:
        this.newInventory.quantity,

      reservedQuantity:
        this.newInventory.reservedQuantity,

      availableQuantity:
        this.newInventory.quantity -
        this.newInventory.reservedQuantity,

      reorderLevel:
        this.newInventory.reorderLevel,

      unitPrice:
        this.newInventory.unitPrice
    };

    this.inventoryService
      .createInventory(payload)
      .subscribe({
        next: created => {
          if (!imageFile) {
            this.finishInventorySave();
            return;
          }

          this.inventoryService
            .uploadInventoryImage(created.id, imageFile)
            .subscribe({
              next: () => {
                this.finishInventorySave();
              },
              error: () => {
                this.finishInventorySave(
                  'Inventory record created, but the image could not be uploaded yet. You can add it from inventory details once the backend upload endpoint is connected.'
                );
              }
            });
        },

        error: (error: any) => {
          console.error(
            'Failed to create inventory:',
            error
          );

          this.addInventoryError =
            error?.error?.message ||
            'Unable to create inventory record. Please try again.';

          this.savingInventory = false;
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  private finishInventorySave(notice = ''): void {
    this.savingInventory = false;
    this.selectedImageFile = null;
    this.showAddInventoryModal = false;
    this.imageNotice = notice;
    this.loadInventory();
    this.changeDetectorRef.markForCheck();
  }

  // ================================================================
  // VIEW INVENTORY
  // ================================================================

  viewInventory(inventoryId: string): void {
    this.viewInventoryError = '';
    this.imageUploadError = '';
    this.imageUploadSuccess = '';
    this.viewImageFile = null;
    this.selectedInventory = null;
    this.loadingInventory = true;
    this.showViewInventoryModal = true;

    this.inventoryService
      .getInventoryItem(inventoryId)
      .subscribe({
        next: (inventoryItem: InventoryItem) => {
          this.selectedInventory = inventoryItem;
          this.loadingInventory = false;
          this.changeDetectorRef.markForCheck();
        },

        error: (error: any) => {
          console.error(
            'Failed to load inventory record:',
            error
          );

          this.viewInventoryError =
            error?.error?.message ||
            'Unable to load inventory details. Please try again.';

          this.loadingInventory = false;
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  closeViewInventoryModal(): void {

    if (this.loadingInventory || this.updatingStock || this.uploadingInventoryImage) {
      return;
    }

    this.showViewInventoryModal = false;
    this.selectedInventory = null;
    this.viewInventoryError = '';
    this.stockAction = null;
    this.stockActionQuantity = 0;
    this.stockActionError = '';
    this.stockActionSuccess = '';
    this.viewImageFile = null;
    this.imageUploadError = '';
    this.imageUploadSuccess = '';
  }

  uploadSelectedInventoryImage(): void {
    const item = this.selectedInventory;
    const file = this.viewImageFile;

    if (!item || !file || this.uploadingInventoryImage) {
      return;
    }

    this.uploadingInventoryImage = true;
    this.imageUploadError = '';
    this.imageUploadSuccess = '';

    this.inventoryService
      .uploadInventoryImage(item.id, file)
      .subscribe({
        next: uploadedUrl => {
          this.mediaService.invalidate(item.imageUrl);
          const nextImageUrl = uploadedUrl ?? item.imageUrl ?? null;
          const updated: InventoryItem = {
            ...item,
            imageUrl: nextImageUrl
          };
          this.selectedInventory = updated;
          this.inventory = this.inventory.map(record =>
            record.id === updated.id ? updated : record
          );
          this.filteredInventory = this.filteredInventory.map(record =>
            record.id === updated.id ? updated : record
          );
          this.viewImageFile = null;
          this.uploadingInventoryImage = false;
          this.imageUploadSuccess = 'Inventory image saved successfully.';
          this.changeDetectorRef.markForCheck();
        },
        error: error => {
          this.uploadingInventoryImage = false;
          this.imageUploadError =
            error?.error?.message ||
            'Unable to upload inventory image. Please try again.';
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  openStockAction(action: 'RESTOCK' | 'ADJUST'): void {
    const inventory = this.selectedInventory;
    if (!inventory) {
      return;
    }

    this.stockAction = action;
    this.stockActionQuantity =
      action === 'RESTOCK'
        ? 1
        : inventory.quantity;
    this.stockActionError = '';
    this.stockActionSuccess = '';
  }

  cancelStockAction(): void {
    this.stockAction = null;
    this.stockActionQuantity = 0;
    this.stockActionError = '';
  }

  saveStockAction(): void {
    const inventory = this.selectedInventory;
    if (!inventory || !this.stockAction) {
      return;
    }
    const action = this.stockAction;

    const input = Number(this.stockActionQuantity);
    if (!Number.isFinite(input) || input < 0) {
      this.stockActionError =
        'Enter a valid quantity that is zero or greater.';
      return;
    }

    if (
      this.stockAction === 'RESTOCK'
      && input === 0
    ) {
      this.stockActionError =
        'Enter an amount greater than zero to restock.';
      return;
    }

    const nextQuantity =
      this.stockAction === 'RESTOCK'
        ? inventory.quantity + input
        : input;

    if (nextQuantity < (inventory.reservedQuantity ?? 0)) {
      this.stockActionError =
        'Stock quantity cannot be lower than the reserved quantity.';
      return;
    }

    this.updatingStock = true;
    this.stockActionError = '';
    this.inventoryService.updateInventory(inventory.id, {
      quantity: nextQuantity,
      reservedQuantity: inventory.reservedQuantity ?? 0,
      availableQuantity:
        nextQuantity - (inventory.reservedQuantity ?? 0)
    }).subscribe({
      next: updated => {
        const merged = {
          ...inventory,
          ...updated,
          quantity: updated.quantity ?? nextQuantity,
          reservedQuantity:
            updated.reservedQuantity ?? inventory.reservedQuantity ?? 0,
          availableQuantity:
            updated.availableQuantity ??
            nextQuantity - (inventory.reservedQuantity ?? 0)
        };
        this.selectedInventory = merged;
        this.inventory = this.inventory.map(item =>
          item.id === merged.id ? merged : item
        );
        this.filteredInventory = this.filteredInventory.map(item =>
          item.id === merged.id ? merged : item
        );
        this.updatingStock = false;
        this.stockAction = null;
        this.stockActionQuantity = 0;
        this.stockActionSuccess =
          action === 'RESTOCK'
            ? 'Stock restocked successfully.'
            : 'Stock adjusted successfully.';
        this.changeDetectorRef.markForCheck();
      },
      error: error => {
        this.updatingStock = false;
        this.stockActionError =
          error?.error?.message ||
          'Unable to update stock. Please try again.';
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  // ================================================================
  // WAREHOUSES
  // ================================================================

  get warehouses(): string[] {
    const values = this.inventory
      .map(item => item.warehouseName)
      .filter(
        (warehouse): warehouse is string =>
          !!warehouse
      );

    return [...new Set(values)];
  }
}


import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, finalize, forkJoin, of, timeout } from 'rxjs';
import { Driver } from '../../models/driver.model';
import { Organization, OrganizationService } from '../../services/organization';
import { DriverManagementService } from '../../services/driver-management.service';
import {
  CargoCategory,
  Vehicle,
  VehicleStatus,
  VehicleType
} from '../../models/vehicle.model';
import { FleetManagementService } from '../../services/fleet-management.service';
import { MediaService } from '../../services/media.service';
import { MediaThumb } from '../../shared/components/media-thumb/media-thumb';
import { ImagePicker } from '../../shared/components/image-picker/image-picker';

@Component({
  selector: 'app-fleet-management',
  standalone: true,
  imports: [CommonModule, FormsModule, MediaThumb, ImagePicker],
  templateUrl: './fleet-management.html',
  styleUrl: './fleet-management.css'
})
export class FleetManagement implements OnInit {
  private readonly fleetService = inject(FleetManagementService);
  private readonly driverService = inject(DriverManagementService);
  private readonly organizationService = inject(OrganizationService);
  private readonly mediaService = inject(MediaService);
  private readonly cdr = inject(ChangeDetectorRef);

  vehicles: Vehicle[] = [];
  drivers: Driver[] = [];
  organizations: Organization[] = [];
  searchTerm = '';
  loading = false;
  loadingResources = false;
  showForm = false;
  selectedVehicle: Vehicle | null = null;
  errorMessage = '';
  successMessage = '';

  readonly vehicleTypes: VehicleType[] = this.fleetService.getVehicleTypes();
  readonly cargoOptions: CargoCategory[] = this.fleetService.getCargoCategories();

  form = this.emptyForm();
  volumeDraft = 0;
  selectedImageFile: File | null = null;
  detailImageFile: File | null = null;
  uploadingVehicleImage = false;

  ngOnInit(): void {
    this.refreshVehicles();
  }

  private emptyForm() {
    return {
      registrationNumber: '',
      make: '',
      model: '',
      year: new Date().getFullYear(),
      type: 'MEDIUM_TRUCK' as VehicleType,
      ownerOrganizationId: '',
      maxWeightKg: 5000,
      cargoVolumeM3: 20,
      cargoCategories: ['GENERAL'] as CargoCategory[],
      hasCompartments: false,
      refrigerated: false,
      assignedDriverId: '',
      status: 'AVAILABLE' as VehicleStatus,
      lastServiceDate: '',
      nextServiceDate: '',
      notes: ''
    };
  }

  refreshVehicles(): void {
    this.loading = true;
    this.fleetService
      .getVehicles()
      .pipe(
        timeout({ first: 12000 }),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: vehicles => {
          this.vehicles = vehicles;
          this.enrichVehicles();
          this.cdr.markForCheck();

          const needsEnrichment = vehicles.some(
            vehicle =>
              (!vehicle.ownerOrganizationName?.trim() && !!vehicle.ownerOrganizationId) ||
              (!vehicle.assignedDriverName?.trim() && !!vehicle.assignedDriverId)
          );
          if (needsEnrichment && (!this.organizations.length || !this.drivers.length)) {
            this.loadResources();
          }
        },
        error: error => {
          this.errorMessage =
            error?.name === 'TimeoutError'
              ? 'Loading vehicles took too long. Please try again.'
              : 'Unable to load vehicles. Please try again.';
          this.cdr.markForCheck();
        }
      });
  }

  private loadResources(): void {
    if (this.loadingResources) {
      return;
    }
    this.loadingResources = true;
    const failed: string[] = [];

    forkJoin({
      organizations: this.organizationService.getBusinessOrganizations().pipe(
        timeout({ first: 12000 }),
        catchError(() => {
          failed.push('organizations');
          return of<Organization[]>([]);
        })
      ),
      drivers: this.driverService.getDrivers().pipe(
        timeout({ first: 12000 }),
        catchError(() => {
          failed.push('drivers');
          return of<Driver[]>([]);
        })
      )
    })
      .pipe(
        finalize(() => {
          this.loadingResources = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe(({ organizations, drivers }) => {
        if (organizations.length) {
          this.organizations = organizations;
        }
        if (drivers.length) {
          this.drivers = drivers;
        }
        this.enrichVehicles();
        if (failed.length > 0 && !this.errorMessage) {
          this.errorMessage = `Unable to load ${failed.join(' and ')}. Please try again.`;
        }
        this.cdr.markForCheck();
      });
  }

  get distributorOrganizations(): Organization[] {
    return this.organizations.filter(
      organization => organization.type === 'DISTRIBUTOR'
    );
  }

  get filteredVehicles(): Vehicle[] {
    const query = this.searchTerm.trim().toLowerCase();

    return this.vehicles.filter(vehicle => {
      const matchesQuery =
        !query ||
        vehicle.registrationNumber.toLowerCase().includes(query) ||
        vehicle.make.toLowerCase().includes(query) ||
        vehicle.model.toLowerCase().includes(query) ||
        (vehicle.ownerOrganizationName ?? '').toLowerCase().includes(query) ||
        (vehicle.assignedDriverName ?? '').toLowerCase().includes(query);

      return matchesQuery;
    });
  }

  get totalVehicles(): number {
    return this.vehicles.length;
  }

  get availableVehicles(): number {
    return this.vehicles.filter(v => v.status === 'AVAILABLE').length;
  }

  get assignedVehicles(): number {
    return this.vehicles.filter(v =>
      v.status === 'ASSIGNED' || v.status === 'IN_TRANSIT'
    ).length;
  }

  get maintenanceVehicles(): number {
    return this.vehicles.filter(v => v.status === 'MAINTENANCE').length;
  }

  get availableDrivers() {
    return this.drivers.filter(driver => driver.status === 'APPROVED');
  }

  openRegistration(): void {
    this.errorMessage = '';
    this.successMessage = '';
    this.selectedVehicle = null;
    this.selectedImageFile = null;
    this.form = this.emptyForm();
    this.showForm = true;
    if (!this.organizations.length || !this.drivers.length) {
      this.loadResources();
    }
  }

  closeForm(): void {
    this.showForm = false;
    this.selectedImageFile = null;
  }

  onOrganizationChange(): void {
    this.form.assignedDriverId = '';
  }

  toggleCargo(category: CargoCategory, checked: boolean): void {
    if (checked && !this.form.cargoCategories.includes(category)) {
      this.form.cargoCategories = [...this.form.cargoCategories, category];
    } else if (!checked) {
      this.form.cargoCategories = this.form.cargoCategories.filter(
        item => item !== category
      );
    }
  }

  registerVehicle(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.form.cargoCategories.length) {
      this.errorMessage = 'Select at least one supported cargo category.';
      return;
    }

    if (this.form.refrigerated &&
        !this.form.cargoCategories.includes('FOOD') &&
        !this.form.cargoCategories.includes('PERISHABLE')) {
      this.errorMessage =
        'Refrigerated vehicles must support food or perishable cargo.';
      return;
    }

    const organization = this.distributorOrganizations.find(
      item => item.id === this.form.ownerOrganizationId
    );

    if (!organization) {
      this.errorMessage = 'Select a distributor organization.';
      return;
    }

    const driver = this.availableDrivers.find(
      item => item.id === this.form.assignedDriverId
    );

    const imageFile = this.selectedImageFile;

    this.fleetService.registerVehicle({
        registrationNumber: this.form.registrationNumber,
        make: this.form.make.trim(),
        model: this.form.model.trim(),
        year: Number(this.form.year),
        type: this.form.type,
        ownerOrganizationId: organization.id,
        ownerOrganizationName: organization.name,
        maxWeightKg: Number(this.form.maxWeightKg),
        cargoVolumeM3: Number(this.form.cargoVolumeM3),
        cargoCategories: [...this.form.cargoCategories],
        hasCompartments: this.form.hasCompartments,
        refrigerated: this.form.refrigerated,
        assignedDriverId: driver?.id ?? null,
        assignedDriverName: driver?.fullName ?? null,
        status: this.form.assignedDriverId ? 'ASSIGNED' : this.form.status,
        lastServiceDate: this.form.lastServiceDate,
        nextServiceDate: this.form.nextServiceDate,
        notes: this.form.notes.trim()
      })
      .subscribe({
        next: created => {
          if (!imageFile) {
            this.finishRegistration('Vehicle added successfully.');
            return;
          }

          this.fleetService.uploadVehicleImage(created.id, imageFile).subscribe({
            next: () => {
              this.finishRegistration('Vehicle and photo added successfully.');
            },
            error: () => {
              this.finishRegistration(
                'Vehicle added, but the photo could not be uploaded yet. You can upload it from vehicle details once the backend upload endpoint is connected.'
              );
            }
          });
        },
        error: error => {
          this.errorMessage = this.getApiErrorMessage(
            error,
            'Unable to register vehicle.'
          );
          this.cdr.markForCheck();
        }
      });
  }

  private finishRegistration(message: string): void {
    this.refreshVehicles();
    this.showForm = false;
    this.selectedImageFile = null;
    this.form = this.emptyForm();
    this.successMessage = message;
    this.cdr.markForCheck();
  }

  viewVehicle(vehicle: Vehicle): void {
    this.selectedVehicle = vehicle;
    this.volumeDraft = vehicle.cargoVolumeM3;
    this.detailImageFile = null;
    this.errorMessage = '';
    this.successMessage = '';
  }

  uploadSelectedVehiclePhoto(): void {
    const vehicle = this.selectedVehicle;
    const file = this.detailImageFile;
    if (!vehicle || !file || this.uploadingVehicleImage) {
      return;
    }

    this.uploadingVehicleImage = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.fleetService.uploadVehicleImage(vehicle.id, file).subscribe({
      next: uploadedUrl => {
        this.mediaService.invalidate(vehicle.imageUrl);
        const nextUrl = uploadedUrl ?? vehicle.imageUrl ?? null;
        const nextGallery = nextUrl
          ? [nextUrl, ...(vehicle.imageUrls ?? []).filter(url => url !== nextUrl)]
          : vehicle.imageUrls;
        const updated: Vehicle = {
          ...vehicle,
          imageUrl: nextUrl,
          imageUrls: nextGallery
        };
        this.vehicles = this.vehicles.map(item =>
          item.id === updated.id ? updated : item
        );
        this.selectedVehicle = updated;
        this.detailImageFile = null;
        this.uploadingVehicleImage = false;
        this.successMessage = `${vehicle.registrationNumber} photo saved.`;
        this.cdr.markForCheck();
      },
      error: error => {
        this.uploadingVehicleImage = false;
        this.errorMessage = this.getApiErrorMessage(
          error,
          'Unable to upload vehicle photo.'
        );
        this.cdr.markForCheck();
      }
    });
  }

  saveCargoVolume(): void {
    if (!this.selectedVehicle) {
      return;
    }

    const cargoVolumeM3 = Number(this.volumeDraft);
    if (!Number.isFinite(cargoVolumeM3) || cargoVolumeM3 <= 0) {
      this.errorMessage = 'Enter a cargo volume greater than 0.';
      return;
    }

    const current = this.selectedVehicle;
    this.fleetService.updateCargoVolume(current.id, cargoVolumeM3).subscribe({
      next: updated => {
        const saved = {
          ...updated,
          ownerOrganizationName: current.ownerOrganizationName || updated.ownerOrganizationName
        };
        this.vehicles = this.vehicles.map(vehicle =>
          vehicle.id === saved.id ? saved : vehicle
        );
        this.selectedVehicle = saved;
        this.volumeDraft = saved.cargoVolumeM3;
        this.successMessage = `${saved.registrationNumber} cargo volume saved.`;
        this.errorMessage = '';
        this.cdr.markForCheck();
      },
      error: error => {
        this.errorMessage = this.getApiErrorMessage(
          error,
          'Unable to save the cargo volume.'
        );
        this.cdr.markForCheck();
      }
    });
  }

  closeDetails(): void {
    this.selectedVehicle = null;
    this.detailImageFile = null;
  }

  changeStatus(vehicle: Vehicle, status: VehicleStatus): void {
    this.fleetService.updateVehicleStatus(vehicle.id, status).subscribe({
      next: updated => {
        this.refreshVehicles();
        this.selectedVehicle = updated;
        this.successMessage = `${vehicle.registrationNumber} updated to ${this.statusLabel(status)}.`;
        this.errorMessage = '';
        this.cdr.markForCheck();
      },
      error: error => {
        this.errorMessage = this.getApiErrorMessage(
          error,
          'Unable to update this vehicle.'
        );
        this.cdr.markForCheck();
      }
    });
  }

  statusLabel(status: VehicleStatus): string {
    const labels: Record<VehicleStatus, string> = {
      AVAILABLE: 'Available',
      ASSIGNED: 'Assigned',
      IN_TRANSIT: 'In transit',
      MAINTENANCE: 'Maintenance',
      INACTIVE: 'Inactive'
    };

    return labels[status];
  }

  typeLabel(type: VehicleType): string {
    return type.replace(/_/g, ' ').toLowerCase()
      .replace(/\b\w/g, letter => letter.toUpperCase());
  }

  cargoLabel(category: CargoCategory): string {
    return category.replace(/_/g, ' ').toLowerCase()
      .replace(/\b\w/g, letter => letter.toUpperCase());
  }

  clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }

  private getApiErrorMessage(error: unknown, fallback: string): string {
    if (
      error instanceof HttpErrorResponse &&
      typeof error.error?.message === 'string'
    ) {
      return error.error.message;
    }

    return fallback;
  }

  trackByVehicleId(_index: number, vehicle: Vehicle): string {
    return vehicle.id;
  }

  private enrichVehicles(): void {
    const organizationNames = new Map(
      this.organizations.map(organization => [organization.id, organization.name])
    );
    const driverNames = new Map(
      this.drivers.map(driver => [driver.id, driver.fullName])
    );

    this.vehicles = this.vehicles.map(vehicle => ({
      ...vehicle,
      ownerOrganizationName:
        vehicle.ownerOrganizationName?.trim() ||
        organizationNames.get(vehicle.ownerOrganizationId) ||
        '',
      assignedDriverName:
        vehicle.assignedDriverName?.trim() ||
        (vehicle.assignedDriverId
          ? driverNames.get(vehicle.assignedDriverId) ?? null
          : null)
    }));

    if (this.selectedVehicle) {
      this.selectedVehicle = this.vehicles.find(
        vehicle => vehicle.id === this.selectedVehicle?.id
      ) ?? this.selectedVehicle;
    }
  }
}

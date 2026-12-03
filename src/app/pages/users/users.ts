import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject
} from '@angular/core';

import {
  CommonModule
} from '@angular/common';

import {
  FormsModule
} from '@angular/forms';

import {
  UsersService
} from '../../services/users';

import {
  User,
  UserRole,
  UserStatus
} from '../../models/user.model';
import { AuthService } from '../../services/auth';
import { MediaService } from '../../services/media.service';
import { DriverManagementService } from '../../services/driver-management.service';
import { Driver, DriverStatus } from '../../models/driver.model';


@Component({
  selector: 'app-users',

  standalone: true,

  imports: [
    CommonModule,
    FormsModule
  ],

  templateUrl: './users.html',

  styleUrl: './users.css'
})
export class Users implements OnInit {

  private usersService = inject(UsersService);
  private driverService = inject(DriverManagementService);
  private changeDetectorRef = inject(ChangeDetectorRef);
  private authService = inject(AuthService);
  private media = inject(MediaService);

  avatarPreviews: Record<string, string> = {};
  photoUploading = false;
  photoError = '';


  // ============================================================
  // DATA
  // ============================================================

  allUsers: User[] = [];

  users: User[] = [];
  totalSystemUsers = 0;


  // ============================================================
  // STATE
  // ============================================================

  loading = false;

  errorMessage = '';

  actionLoading = false;

  actionUserId: string | null = null;

  deleteLoadingUserId: string | null = null;


  // ============================================================
  // SEARCH
  // ============================================================

  searchTerm = '';


  // ============================================================
  // VIEW USER
  // ============================================================

  showViewUserModal = false;

  selectedUser: User | null = null;
  selectedDriver: Driver | null = null;
  approvingDriver = false;
  driverActionMessage = '';

  loadingUser = false;

  viewUserError = '';


  // ============================================================
  // PAGINATION
  // ============================================================

  currentPage = 0;

  pageSize = 10;


  // ============================================================
  // ROLE OPTIONS
  // ============================================================

  roleOptions: {
    value: string;
    label: string;
  }[] = [

    {
      value: 'SUPER_ADMIN',
      label: 'Super Admin'
    },

    {
      value: 'PLATFORM_ADMIN',
      label: 'Platform Admin'
    },

    {
      value: 'ORGANIZATION_ADMIN',
      label: 'Organization Admin'
    },

    {
      value: 'MANUFACTURER_ADMIN',
      label: 'Manufacturer Admin'
    },

    {
      value: 'MANUFACTURER_STAFF',
      label: 'Manufacturer Staff'
    },

    {
      value: 'DISTRIBUTOR_ADMIN',
      label: 'Distributor Admin'
    },

    {
      value: 'DISTRIBUTOR_STAFF',
      label: 'Distributor Staff'
    },

    {
      value: 'DRIVER',
      label: 'Driver'
    },

    {
      value: 'CUSTOMER',
      label: 'Customer'
    }

  ];

  get isPlatformAdmin(): boolean {
    return this.authService.isPlatformAdmin();
  }

  get visibleUsers(): User[] {
    return this.isPlatformAdmin
      ? this.allUsers
      : this.allUsers.filter(user => user.role === 'CUSTOMER');
  }


  // ============================================================
  // STATUS OPTIONS
  // ============================================================

  statusOptions = [

    {
      value: 'ALL',
      label: 'All Statuses'
    },

    {
      value: 'ACTIVE',
      label: 'Active'
    },

    {
      value: 'DEACTIVATED',
      label: 'Deactivated'
    },

    {
      value: 'SUSPENDED',
      label: 'Suspended'
    },

    {
      value: 'PENDING',
      label: 'Pending'
    }

  ];


  // ============================================================
  // INITIALIZATION
  // ============================================================

  ngOnInit(): void {

    this.loadUsers();

  }


  // ============================================================
  // LOAD USERS FROM BACKEND
  // ============================================================

  loadUsers(): void {

    this.loading = true;

    this.errorMessage = '';


    this.usersService
      .getUsers()
      .subscribe({

        next: (users) => {

          this.allUsers = users;
          this.loadAvatarPreviews(users);

          this.applyFilters();

          this.loading = false;
          this.changeDetectorRef.markForCheck();

        },

        error: (error) => {

          console.error(
            'Failed to load users:',
            error
          );

          this.errorMessage =
            error?.error?.message ||
            'Unable to load users. Please try again.';

          this.loading = false;
          this.changeDetectorRef.markForCheck();

        }

      });

    if (this.isPlatformAdmin) {
      this.usersService.getUserCount().subscribe({
        next: total => {
          this.totalSystemUsers = total;
          this.changeDetectorRef.markForCheck();
        },
        error: error => {
          console.error('Failed to load total user count:', error);
          this.totalSystemUsers = this.allUsers.length;
          this.changeDetectorRef.markForCheck();
        }
      });
    }

  }


  // ============================================================
  // FILTER USERS
  // ============================================================

  applyFilters(): void {

    let filteredUsers = [
      ...this.visibleUsers
    ];


    // ----------------------------------------------------------
    // SEARCH
    // ----------------------------------------------------------

    const search =
      this.searchTerm
        .trim()
        .toLowerCase();


    if (search) {

      filteredUsers =
        filteredUsers.filter(user =>

          user.name
            ?.toLowerCase()
            .includes(search)

          ||

          user.email
            ?.toLowerCase()
            .includes(search)

          ||

          user.phone
            ?.toLowerCase()
            .includes(search)

          ||

          user.role
            ?.toLowerCase()
            .includes(search)

          ||

          user.organizationName
            ?.toLowerCase()
            .includes(search)

        );

    }


    // ----------------------------------------------------------
    // STORE FILTERED DATA
    // ----------------------------------------------------------

    this.users = filteredUsers;

    this.currentPage = 0;

  }


  // ============================================================
  // SEARCH
  // ============================================================

  searchUsers(): void {

    this.applyFilters();

  }


  // ============================================================
  // ============================================================
  // PAGINATED USERS
  // ============================================================

  get paginatedUsers(): User[] {

    const start =
      this.currentPage *
      this.pageSize;

    return this.users.slice(
      start,
      start + this.pageSize
    );

  }


  // ============================================================
  // TOTAL PAGES
  // ============================================================

  get totalPages(): number {

    return Math.max(
      1,
      Math.ceil(
        this.users.length /
        this.pageSize
      )
    );

  }


  // ============================================================
  // NEXT PAGE
  // ============================================================

  nextPage(): void {

    if (
      this.currentPage <
      this.totalPages - 1
    ) {

      this.currentPage++;

    }

  }


  // ============================================================
  // PREVIOUS PAGE
  // ============================================================

  previousPage(): void {

    if (
      this.currentPage > 0
    ) {

      this.currentPage--;

    }

  }


  // ============================================================
  // STATUS CLASS
  // ============================================================

  getStatusClass(
    status?: string
  ): string {

    return (
      status ??
      'PENDING'
    )
      .toLowerCase();

  }


  // ============================================================
  // ROLE LABEL
  // ============================================================

  getRoleLabel(
    role?: string
  ): string {

    if (!role) {
      return 'Unknown';
    }


    const option =
      this.roleOptions.find(
        item =>
          item.value === role
      );


    return (
      option?.label ||
      role
        .replace(/_/g, ' ')
        .replace(
          /\b\w/g,
          letter =>
            letter.toUpperCase()
        )
    );

  }


  // ============================================================
  // VIEW USER
  // ============================================================

  viewUser(
    userId: string
  ): void {

    this.viewUserError = '';

    this.selectedUser = null;

    this.loadingUser = true;

    this.showViewUserModal = true;


    this.usersService
      .getUser(userId)
      .subscribe({

        next: (user) => {

          this.selectedUser = user;
          this.photoError = '';
          this.loadAvatarPreviews([user]);
          this.selectedDriver = null;
          this.driverActionMessage = '';
          this.loadingUser = false;
          this.changeDetectorRef.markForCheck();
          if (user.role === 'DRIVER') {
            this.loadDriverApproval(user.id);
          }

        },

        error: (error) => {

          console.error(
            'Failed to load user:',
            error
          );

          this.viewUserError =
            error?.error?.message ||
            'Unable to load user details.';

          this.loadingUser = false;
          this.changeDetectorRef.markForCheck();

        }

      });

  }


  // ============================================================
  // CLOSE USER MODAL
  // ============================================================

  closeViewUserModal(): void {

    if (this.loadingUser) {
      return;
    }

    this.showViewUserModal = false;

    this.selectedUser = null;
    this.selectedDriver = null;
    this.driverActionMessage = '';
    this.approvingDriver = false;

    this.viewUserError = '';
    this.photoError = '';
    this.photoUploading = false;

  }

  onUserPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const user = this.selectedUser;
    input.value = '';
    if (!file || !user || user.role === 'SUPER_ADMIN') {
      return;
    }
    const invalid = this.media.validateImageFile(file);
    if (invalid || file.type === 'image/gif') {
      this.photoError = invalid ?? 'Select a PNG, JPEG, or WebP image up to 5 MB.';
      return;
    }
    this.photoUploading = true;
    this.photoError = '';
    this.usersService.uploadAvatar(user.id, file).subscribe({
      next: avatarUrl => {
        this.photoUploading = false;
        const nextUrl = avatarUrl ?? user.avatarUrl;
        this.selectedUser = { ...user, avatarUrl: nextUrl };
        this.replaceUser(this.selectedUser);
        if (user.avatarUrl) {
          this.media.invalidate(user.avatarUrl);
        }
        this.media.resolveImageUrl(nextUrl).subscribe(url => {
          if (url) {
            this.avatarPreviews[user.id] = url;
          }
          this.changeDetectorRef.markForCheck();
        });
      },
      error: error => {
        this.photoUploading = false;
        this.photoError = error?.error?.message || 'The photo could not be saved.';
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  private loadAvatarPreviews(users: User[]): void {
    for (const user of users) {
      if (!user.avatarUrl || this.avatarPreviews[user.id]) {
        continue;
      }
      this.media.resolveImageUrl(user.avatarUrl).subscribe(url => {
        if (url) {
          this.avatarPreviews[user.id] = url;
          this.changeDetectorRef.markForCheck();
        }
      });
    }
  }


  // ============================================================
  // CHECK PROTECTED USER
  // ============================================================

  isProtectedUser(
    user: User
  ): boolean {

    return (
      user.role === 'SUPER_ADMIN' ||
      user.role === 'PLATFORM_ADMIN'
    );

  }


  // ============================================================
  // ACTIVATE USER
  // ============================================================

  activateUser(
    user: User
  ): void {

    if (
      !this.isPlatformAdmin ||
      this.isProtectedUser(user) ||
      !user.id ||
      this.actionLoading
    ) {
      return;
    }


    this.actionLoading = true;

    this.actionUserId = user.id;


    this.usersService
      .activateUser(user.id)
      .subscribe({

        next: (updatedUser) => {

          this.replaceUser(
            updatedUser
          );

          this.actionLoading = false;

          this.actionUserId = null;
          this.changeDetectorRef.markForCheck();

        },

        error: (error) => {

          console.error(
            'Failed to activate user:',
            error
          );

          this.errorMessage =
            error?.error?.message ||
            'Unable to activate user.';

          this.actionLoading = false;

          this.actionUserId = null;
          this.changeDetectorRef.markForCheck();

        }

      });

  }


  // ============================================================
  // DEACTIVATE USER
  // ============================================================

  deactivateUser(
    user: User
  ): void {

    if (
      !this.isPlatformAdmin ||
      this.isProtectedUser(user) ||
      !user.id ||
      this.actionLoading
    ) {
      return;
    }


    this.actionLoading = true;

    this.actionUserId = user.id;


    this.usersService
      .deactivateUser(user.id)
      .subscribe({

        next: (updatedUser) => {

          this.replaceUser(
            updatedUser
          );

          this.actionLoading = false;

          this.actionUserId = null;
          this.changeDetectorRef.markForCheck();

        },

        error: (error) => {

          console.error(
            'Failed to deactivate user:',
            error
          );

          this.errorMessage =
            error?.error?.message ||
            'Unable to deactivate user.';

          this.actionLoading = false;

          this.actionUserId = null;
          this.changeDetectorRef.markForCheck();

        }

      });

  }


  // ============================================================
  // SUSPEND USER
  // ============================================================

  suspendUser(
    user: User
  ): void {

    if (
      !this.isPlatformAdmin ||
      this.isProtectedUser(user) ||
      !user.id ||
      this.actionLoading
    ) {
      return;
    }


    this.actionLoading = true;

    this.actionUserId = user.id;


    this.usersService
      .suspendUser(user.id)
      .subscribe({

        next: (updatedUser) => {

          this.replaceUser(
            updatedUser
          );

          this.actionLoading = false;

          this.actionUserId = null;
          this.changeDetectorRef.markForCheck();

        },

        error: (error) => {

          console.error(
            'Failed to suspend user:',
            error
          );

          this.errorMessage =
            error?.error?.message ||
            'Unable to suspend user.';

          this.actionLoading = false;

          this.actionUserId = null;
          this.changeDetectorRef.markForCheck();

        }

      });

  }

  deleteUser(user: User): void {
    if (
      this.isPlatformAdmin ||
      this.isProtectedUser(user) ||
      this.actionLoading ||
      this.deleteLoadingUserId
    ) {
      return;
    }

    const confirmed = window.confirm(
      'Are you sure you want to delete this user? This cannot be undone.'
    );

    if (!confirmed) {
      return;
    }

    this.errorMessage = '';
    this.deleteLoadingUserId = user.id;

    this.usersService
      .deleteUser(user.id)
      .subscribe({
        next: () => {
          this.allUsers = this.allUsers.filter(
            existingUser => existingUser.id !== user.id
          );
          this.applyFilters();
          this.deleteLoadingUserId = null;

          if (this.selectedUser?.id === user.id) {
            this.closeViewUserModal();
          }
          this.changeDetectorRef.markForCheck();
        },
        error: error => {
          console.error('Failed to delete user:', error);
          this.errorMessage =
            error?.status === 405
              ? 'The server does not allow DELETE at this URL. Check the backend-supported user-delete route and method.'
              : error?.error?.message ||
                'Unable to delete user. Please try again.';
          this.deleteLoadingUserId = null;
          this.changeDetectorRef.markForCheck();
        }
      });
  }


  // ============================================================
  // UPDATE LOCAL USER
  // ============================================================

  private replaceUser(
    updatedUser: User
  ): void {

    const index =
      this.allUsers.findIndex(
        user =>
          user.id ===
          updatedUser.id
      );


    if (index !== -1) {

      this.allUsers[index] =
        updatedUser;

    }


    this.applyFilters();


    // Keep modal details synchronized
    if (
      this.selectedUser?.id ===
      updatedUser.id
    ) {

      this.selectedUser =
        updatedUser;

    }

  }


  // ============================================================
  // TRACK USER
  // ============================================================

  sendSelectedDriverLogin(): void {
    const driver = this.selectedDriver;
    if (!driver || driver.status !== 'APPROVED' || this.approvingDriver) {
      return;
    }
    this.approvingDriver = true;
    this.driverActionMessage = '';
    this.driverService.sendLoginEmail(driver.id).subscribe({
      next: updated => {
        this.selectedDriver = updated;
        this.approvingDriver = false;
        if (this.selectedUser) {
          this.selectedUser = { ...this.selectedUser, phoneVerified: true };
          this.replaceUser(this.selectedUser);
        }
        this.driverActionMessage =
          `A temporary password was sent to ${updated.email}. They can change it in the driver app later.`;
        this.changeDetectorRef.markForCheck();
      },
      error: error => {
        this.approvingDriver = false;
        this.driverActionMessage =
          error?.error?.message || 'Unable to send the sign-in email.';
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  approveSelectedDriver(): void {
    const driver = this.selectedDriver;
    if (!driver || driver.status !== 'PENDING' || this.approvingDriver) {
      return;
    }
    this.approvingDriver = true;
    this.driverActionMessage = '';
    this.driverService.updateDriverStatus(driver.id, 'APPROVED').subscribe({
      next: updated => {
        this.selectedDriver = updated;
        this.approvingDriver = false;
        if (this.selectedUser) {
          this.selectedUser = { ...this.selectedUser, phoneVerified: true };
          this.replaceUser(this.selectedUser);
        }
        this.driverActionMessage =
          `${updated.fullName} is approved. A temporary password was sent to ${updated.email}. They can change it in the driver app later.`;
        this.changeDetectorRef.markForCheck();
      },
      error: error => {
        this.approvingDriver = false;
        this.driverActionMessage =
          error?.error?.message || 'Unable to approve this driver.';
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  driverStatusLabel(status: DriverStatus): string {
    const labels: Record<DriverStatus, string> = {
      PENDING: 'Pending approval',
      APPROVED: 'Approved',
      REJECTED: 'Rejected',
      SUSPENDED: 'Suspended',
      INACTIVE: 'Inactive'
    };
    return labels[status];
  }

  private loadDriverApproval(userId: string): void {
    this.driverService.getDriverById(userId).subscribe({
      next: driver => {
        if (this.selectedUser?.id === userId) {
          this.selectedDriver = driver;
          this.changeDetectorRef.markForCheck();
        }
      },
      error: () => {
        if (this.selectedUser?.id === userId) {
          this.selectedDriver = null;
          this.changeDetectorRef.markForCheck();
        }
      }
    });
  }

  trackByUserId(
    index: number,
    user: User
  ): string {

    return user.id;

  }

}

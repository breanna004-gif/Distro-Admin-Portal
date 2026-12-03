import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject
} from '@angular/core';
import { JsonPipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import { AuditLogsService } from '../../services/audit-logs';
import {
  AuditLog,
  AuditLogResponse
} from '../../models/audit-log.model';
import { ReportColumn, ReportRow } from '../../models/report.model';
import { ReportDownload } from '../../shared/components/report-download/report-download';

@Component({
  selector: 'app-audit-logs',
  standalone: true,
  imports: [
    FormsModule,
    NgClass,
    JsonPipe,
    ReportDownload
  ],
  templateUrl: './audit-logs.html',
  styleUrl: './audit-logs.css'
})
export class AuditLogs implements OnInit {

  private auditLogsService = inject(AuditLogsService);
  private changeDetectorRef = inject(ChangeDetectorRef);
  private route = inject(ActivatedRoute);

  // ==========================================
  // EXPORT CONFIGURATION
  // ==========================================

  readonly reportColumns: ReportColumn[] = [
    { key: 'id', header: 'Audit ID' },
    { key: 'action', header: 'Action' },
    { key: 'resourceType', header: 'Resource' },
    { key: 'resourceId', header: 'Resource ID' },
    { key: 'userName', header: 'User' },
    { key: 'organizationName', header: 'Organization' },
    { key: 'status', header: 'Status' },
    { key: 'ipAddress', header: 'IP Address' },
    { key: 'createdAt', header: 'Date & Time' },
    { key: 'description', header: 'Description' }
  ];

  get reportData(): ReportRow[] {
    return this.auditLogs.map(log => ({
      id: log.id,
      action: this.getActionLabel(log.action),
      resourceType: this.getResourceLabel(log.resourceType),
      resourceId: log.resourceId || '—',
      userName: log.userName || 'System',
      organizationName: log.organizationName || '—',
      status: log.status,
      ipAddress: log.ipAddress || '—',
      createdAt: log.createdAt || '—',
      description: log.description || '—'
    }));
  }

  // ==========================================
  // FILTER OPTIONS
  // ==========================================

  readonly entityTypes: string[] = [
    'USER',
    'ORGANIZATION',
    'PRODUCT',
    'INVENTORY',
    'ORDER',
    'PAYMENT',
    'DELIVERY',
    'AUTHENTICATION'
  ];

  readonly actions: string[] = [
    'CREATE',
    'UPDATE',
    'DELETE',
    'LOGIN',
    'LOGOUT',
    'ASSIGN',
    'ADJUST'
  ];

  readonly statuses: string[] = [
    'SUCCESS',
    'FAILED'
  ];

  // ==========================================
  // PAGE STATE
  // ==========================================

  auditLogs: AuditLog[] = [];
  allFetchedLogs: AuditLog[] = [];

  loading = false;
  errorMessage = '';

  searchTerm = '';
  selectedEntityType = '';
  selectedAction = '';
  selectedStatus = '';

  currentPage = 0;
  pageSize = 20;

  totalElements = 0;
  totalPages = 1;

  // ==========================================
  // VIEW MODAL
  // ==========================================

  showViewAuditLogModal = false;
  selectedAuditLog: AuditLog | null = null;
  loadingAuditLog = false;
  viewAuditLogError = '';

  // ==========================================
  // INITIALIZATION
  // ==========================================

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      const entityType = params.get('entityType');
      const action = params.get('action');
      const search = params.get('search') ?? params.get('entityId');

      if (entityType) {
        this.selectedEntityType = entityType.toUpperCase();
      }
      if (action) {
        this.selectedAction = action.toUpperCase();
      }
      if (search) {
        this.searchTerm = search;
      }

      this.loadAuditLogs();
    });
  }

  // ==========================================
  // CONVERT BACKEND RESPONSE
  // ==========================================

  private mapBackendAuditLog(log: AuditLogResponse): AuditLog {
    const metadata = log.metadata;

    let description = 'No additional details available';
    let status: 'SUCCESS' | 'FAILED' | 'UNKNOWN' = 'SUCCESS';

    if (metadata) {
      const metadataDescription =
        metadata['description'] ??
        metadata['message'] ??
        metadata['details'] ??
        metadata['reason'];

      description =
        typeof metadataDescription === 'string'
          ? metadataDescription
          : JSON.stringify(metadata);

      // Intelligent status detection from metadata
      const rawStatus = String(metadata['status'] ?? '').toUpperCase();
      const statusCode = typeof metadata['statusCode'] === 'number' ? metadata['statusCode'] : null;

      if (
        rawStatus === 'FAILED' ||
        rawStatus === 'FAILURE' ||
        rawStatus === 'ERROR' ||
        metadata['success'] === false ||
        (statusCode !== null && statusCode >= 400) ||
        metadata['error'] !== undefined ||
        metadata['exception'] !== undefined
      ) {
        status = 'FAILED';
      } else if (
        rawStatus === 'SUCCESS' ||
        rawStatus === 'SUCCESSFUL' ||
        rawStatus === 'OK' ||
        metadata['success'] === true ||
        (statusCode !== null && statusCode < 400)
      ) {
        status = 'SUCCESS';
      }
    }

    // Parse changes if present
    let changes: { field: string; before?: unknown; after?: unknown }[] | undefined;
    if (metadata) {
      if (Array.isArray(metadata['changes'])) {
        changes = metadata['changes'] as { field: string; before?: unknown; after?: unknown }[];
      } else if (
        metadata['previousState'] &&
        metadata['newState'] &&
        typeof metadata['previousState'] === 'object' &&
        typeof metadata['newState'] === 'object'
      ) {
        const prev = metadata['previousState'] as Record<string, unknown>;
        const next = metadata['newState'] as Record<string, unknown>;
        const allKeys = Array.from(new Set([...Object.keys(prev), ...Object.keys(next)]));
        changes = allKeys
          .filter(k => JSON.stringify(prev[k]) !== JSON.stringify(next[k]))
          .map(k => ({ field: k, before: prev[k], after: next[k] }));
      }
    }

    const userName = (metadata?.['actorName'] || metadata?.['userName'] || log.actorId || 'System') as string;
    const userEmail = (metadata?.['actorEmail'] || metadata?.['userEmail']) as string | undefined;
    const organizationName = (metadata?.['organizationName'] || metadata?.['orgName']) as string | undefined;
    const userAgent = (metadata?.['userAgent'] || metadata?.['client']) as string | undefined;

    return {
      id: String(log.id),
      userId: log.actorId ?? undefined,
      userName: log.actorName && log.actorName.trim()
        ? log.actorName.trim()
        : userName,
      userEmail,
      organizationName,
      action: log.action || 'UNKNOWN',
      resourceType: log.entityType || 'UNKNOWN',
      resourceId: log.entityId ?? undefined,
      description,
      ipAddress: log.ipAddress ?? undefined,
      userAgent,
      status,
      createdAt: log.createdAt
        ? new Date(log.createdAt).toLocaleString()
        : undefined,
      metadata,
      rawJson: metadata ? JSON.stringify(metadata, null, 2) : undefined,
      changes
    };
  }

  // ==========================================
  // LOAD AUDIT LOGS
  // ==========================================

  loadAuditLogs(): void {
    this.loading = true;
    this.errorMessage = '';

    const entityTypeParam = this.selectedEntityType || undefined;
    const actionParam = this.selectedAction || undefined;

    this.auditLogsService
      .getAuditLogs(
        this.currentPage,
        this.pageSize,
        undefined,
        entityTypeParam,
        undefined,
        actionParam
      )
      .subscribe({
        next: (response) => {
          const backendLogs = response.content ?? [];

          const mappedLogs = backendLogs.map(
            log => this.mapBackendAuditLog(log)
          );

          this.allFetchedLogs = mappedLogs;
          this.auditLogs = this.applyFilters(mappedLogs);

          this.totalElements = response.totalElements ?? 0;
          this.totalPages = Math.max(response.totalPages ?? 1, 1);

          this.loading = false;
          this.changeDetectorRef.markForCheck();
        },

        error: (error: any) => {
          console.error('Failed to load audit logs:', error);

          this.errorMessage =
            error?.error?.message ||
            'Unable to load audit logs. Please try again.';

          this.auditLogs = [];
          this.allFetchedLogs = [];

          this.totalElements = 0;
          this.totalPages = 1;

          this.loading = false;
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  // ==========================================
  // FILTERING
  // ==========================================

  private applyFilters(logs: AuditLog[]): AuditLog[] {
    let filteredLogs = [...logs];

    // Filter by Status if specified
    if (this.selectedStatus) {
      filteredLogs = filteredLogs.filter(log => log.status === this.selectedStatus);
    }

    // Filter by Search term
    if (this.searchTerm.trim()) {
      const search = this.searchTerm.toLowerCase().trim();

      filteredLogs = filteredLogs.filter(log => {
        const searchableText = [
          log.id,
          log.userId,
          log.userName,
          log.userEmail,
          log.action,
          log.resourceType,
          log.resourceId,
          log.organizationName,
          log.description,
          log.ipAddress
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        return searchableText.includes(search);
      });
    }

    return filteredLogs;
  }

  searchAuditLogs(): void {
    this.currentPage = 0;
    this.loadAuditLogs();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.selectedEntityType = '';
    this.selectedAction = '';
    this.selectedStatus = '';
    this.currentPage = 0;
    this.loadAuditLogs();
  }

  get hasActiveFilters(): boolean {
    return Boolean(
      this.searchTerm.trim() ||
      this.selectedEntityType ||
      this.selectedAction ||
      this.selectedStatus
    );
  }

  // ==========================================
  // PAGINATION
  // ==========================================

  nextPage(): void {
    if (this.currentPage < this.totalPages - 1) {
      this.currentPage++;
      this.loadAuditLogs();
    }
  }

  previousPage(): void {
    if (this.currentPage > 0) {
      this.currentPage--;
      this.loadAuditLogs();
    }
  }

  // ==========================================
  // VIEW AUDIT LOG
  // ==========================================

  viewAuditLog(auditLogId: string): void {
    this.viewAuditLogError = '';
    this.selectedAuditLog = null;
    this.loadingAuditLog = true;
    this.showViewAuditLogModal = true;

    const numericId = Number(auditLogId);

    if (!Number.isInteger(numericId) || numericId <= 0) {
      this.viewAuditLogError = 'Invalid audit log ID.';
      this.loadingAuditLog = false;
      return;
    }

    this.auditLogsService
      .getAuditLog(numericId)
      .subscribe({
        next: (auditLog: AuditLogResponse) => {
          this.selectedAuditLog = this.mapBackendAuditLog(auditLog);
          this.loadingAuditLog = false;
          this.changeDetectorRef.markForCheck();
        },

        error: (error: any) => {
          console.error('Failed to load audit log:', error);

          this.viewAuditLogError =
            error?.error?.message ||
            'Unable to load audit log details. Please try again.';

          this.loadingAuditLog = false;
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  closeViewAuditLogModal(): void {
    if (this.loadingAuditLog) {
      return;
    }

    this.showViewAuditLogModal = false;
    this.selectedAuditLog = null;
    this.viewAuditLogError = '';
  }

  // ==========================================
  // DISPLAY HELPERS
  // ==========================================

  getActionClass(action: string): string {
    return (action || 'unknown')
      .toLowerCase()
      .replace(/_/g, '-');
  }

  getResourceClass(resourceType: string): string {
    return (resourceType || 'unknown')
      .toLowerCase()
      .replace(/_/g, '-');
  }

  getStatusClass(status: string): string {
    return (status || 'unknown')
      .toLowerCase()
      .replace(/_/g, '-');
  }

  getActionLabel(action: string): string {
    switch (action?.toUpperCase()) {
      case 'CREATE':
        return 'Create';
      case 'UPDATE':
        return 'Update';
      case 'DELETE':
        return 'Delete';
      case 'LOGIN':
        return 'Login';
      case 'LOGOUT':
        return 'Logout';
      case 'ASSIGN':
        return 'Assign';
      case 'ADJUST':
        return 'Adjust';
      default:
        return action || 'Unknown';
    }
  }

  getResourceLabel(resourceType: string): string {
    switch (resourceType?.toUpperCase()) {
      case 'USER':
        return 'User';
      case 'ORGANIZATION':
        return 'Organization';
      case 'PRODUCT':
        return 'Product';
      case 'INVENTORY':
        return 'Inventory';
      case 'ORDER':
        return 'Order';
      case 'PAYMENT':
        return 'Payment';
      case 'DELIVERY':
        return 'Delivery';
      case 'AUTHENTICATION':
        return 'Authentication';
      default:
        return resourceType || 'Unknown';
    }
  }

  // ==========================================
  // STATISTICS
  // ==========================================

  getTotalLogs(): number {
    return this.totalElements;
  }

  getSuccessfulLogs(): number {
    const logs = this.allFetchedLogs.length > 0 ? this.allFetchedLogs : this.auditLogs;
    return logs.filter(log => log.status === 'SUCCESS').length;
  }

  getFailedLogs(): number {
    const logs = this.allFetchedLogs.length > 0 ? this.allFetchedLogs : this.auditLogs;
    return logs.filter(log => log.status === 'FAILED').length;
  }

  getTodayLogs(): number {
    const today = new Date().toDateString();
    const logs = this.allFetchedLogs.length > 0 ? this.allFetchedLogs : this.auditLogs;

    return logs.filter(log => {
      if (!log.createdAt) {
        return false;
      }
      return new Date(log.createdAt).toDateString() === today;
    }).length;
  }

  getLoginActivity(): number {
    const logs = this.allFetchedLogs.length > 0 ? this.allFetchedLogs : this.auditLogs;

    return logs.filter(log =>
      ['LOGIN', 'LOGOUT'].includes(log.action.toUpperCase()) ||
      log.resourceType.toUpperCase() === 'AUTHENTICATION'
    ).length;
  }
}

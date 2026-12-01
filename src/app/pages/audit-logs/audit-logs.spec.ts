import { ComponentFixture, TestBed } from '@angular/core/testing';
import { convertToParamMap, ActivatedRoute } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { AuditLogs } from './audit-logs';
import { AuditLogsService } from '../../services/audit-logs';
import { AuditLogPage, AuditLogResponse } from '../../models/audit-log.model';

describe('AuditLogs Component', () => {
  let component: AuditLogs;
  let fixture: ComponentFixture<AuditLogs>;

  const queryParams$ = new BehaviorSubject(convertToParamMap({}));

  const sampleLogsResponse: AuditLogPage = {
    content: [
      {
        id: 101,
        actorId: 'usr-1',
        action: 'CREATE',
        entityType: 'ORDER',
        entityId: 'ord-99',
        ipAddress: '192.168.1.1',
        createdAt: '2026-11-30T09:00:00Z',
        metadata: {
          description: 'Order created successfully',
          status: 'SUCCESS',
          actorName: 'Alice Admin',
          organizationName: 'Logistics Central'
        }
      },
      {
        id: 102,
        actorId: 'usr-2',
        action: 'UPDATE',
        entityType: 'INVENTORY',
        entityId: 'inv-44',
        ipAddress: '10.0.0.12',
        createdAt: '2026-11-30T09:15:00Z',
        metadata: {
          description: 'Stock adjustment failed',
          status: 'FAILED',
          previousState: { quantity: 10 },
          newState: { quantity: 20 }
        }
      },
      {
        id: 103,
        actorId: 'usr-3',
        action: 'LOGIN',
        entityType: 'AUTHENTICATION',
        entityId: null,
        ipAddress: '127.0.0.1',
        createdAt: '2026-11-30T09:30:00Z',
        metadata: {
          description: 'User login',
          statusCode: 200
        }
      }
    ],
    totalElements: 3,
    totalPages: 1,
    number: 0,
    size: 20,
    first: true,
    last: true,
    empty: false
  };

  const mockAuditLogsService = {
    getAuditLogs: vi.fn(),
    getAuditLog: vi.fn(),
    getUserAuditLogs: vi.fn(),
    getOrganizationAuditLogs: vi.fn(),
    getResourceAuditLogs: vi.fn()
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    queryParams$.next(convertToParamMap({}));

    mockAuditLogsService.getAuditLogs.mockReturnValue(of(sampleLogsResponse));

    await TestBed.configureTestingModule({
      imports: [AuditLogs],
      providers: [
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParams$.asObservable(),
            snapshot: { queryParamMap: convertToParamMap({}) }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AuditLogs);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create the component and load logs on initialization', () => {
    expect(component).toBeTruthy();
    expect(mockAuditLogsService.getAuditLogs).toHaveBeenCalledWith(
      0,
      20,
      undefined,
      undefined,
      undefined,
      undefined
    );
    expect(component.auditLogs.length).toBe(3);
    expect(component.totalElements).toBe(3);
  });

  it('accurately parses status, actor, and changes from backend metadata', () => {
    const successLog = component.auditLogs.find(l => l.id === '101');
    const failedLog = component.auditLogs.find(l => l.id === '102');
    const loginLog = component.auditLogs.find(l => l.id === '103');

    expect(successLog?.status).toBe('SUCCESS');
    expect(successLog?.userName).toBe('Alice Admin');
    expect(successLog?.organizationName).toBe('Logistics Central');

    expect(failedLog?.status).toBe('FAILED');
    expect(failedLog?.changes).toBeDefined();
    expect(failedLog?.changes?.[0]).toEqual({
      field: 'quantity',
      before: 10,
      after: 20
    });

    expect(loginLog?.status).toBe('SUCCESS');
  });

  it('computes KPI summary cards properly', () => {
    expect(component.getTotalLogs()).toBe(3);
    expect(component.getSuccessfulLogs()).toBe(2);
    expect(component.getFailedLogs()).toBe(1);
    expect(component.getLoginActivity()).toBe(1);
  });

  it('filters logs by search keyword across ID, user, and descriptions', () => {
    component.searchTerm = 'Alice';
    component.searchAuditLogs();

    expect(component.auditLogs.length).toBe(1);
    expect(component.auditLogs[0].id).toBe('101');
  });

  it('filters logs by status', () => {
    component.selectedStatus = 'FAILED';
    component.searchAuditLogs();

    expect(component.auditLogs.length).toBe(1);
    expect(component.auditLogs[0].id).toBe('102');
  });

  it('passes entityType and action filters to the backend service', () => {
    component.selectedEntityType = 'ORDER';
    component.selectedAction = 'CREATE';
    component.searchAuditLogs();

    expect(mockAuditLogsService.getAuditLogs).toHaveBeenCalledWith(
      0,
      20,
      undefined,
      'ORDER',
      undefined,
      'CREATE'
    );
  });

  it('resets all filters when resetFilters() is called', () => {
    component.searchTerm = 'Alice';
    component.selectedEntityType = 'ORDER';
    component.selectedAction = 'CREATE';
    component.selectedStatus = 'SUCCESS';

    expect(component.hasActiveFilters).toBe(true);

    component.resetFilters();

    expect(component.searchTerm).toBe('');
    expect(component.selectedEntityType).toBe('');
    expect(component.selectedAction).toBe('');
    expect(component.selectedStatus).toBe('');
    expect(component.hasActiveFilters).toBe(false);
  });

  it('generates export data compatible with ReportDownload', () => {
    expect(component.reportColumns.length).toBeGreaterThan(5);
    const data = component.reportData;

    expect(data.length).toBe(3);
    expect(data[0]['id']).toBe('101');
    expect(data[0]['userName']).toBe('Alice Admin');
    expect(data[0]['status']).toBe('SUCCESS');
  });

  it('opens audit log details modal on viewAuditLog', () => {
    const detailResponse: AuditLogResponse = {
      id: 101,
      actorId: 'usr-1',
      action: 'CREATE',
      entityType: 'ORDER',
      entityId: 'ord-99',
      ipAddress: '192.168.1.1',
      createdAt: '2026-11-30T09:00:00Z',
      metadata: {
        description: 'Order created successfully',
        status: 'SUCCESS'
      }
    };
    mockAuditLogsService.getAuditLog.mockReturnValue(of(detailResponse));

    component.viewAuditLog('101');

    expect(component.showViewAuditLogModal).toBe(true);
    expect(mockAuditLogsService.getAuditLog).toHaveBeenCalledWith(101);
    expect(component.selectedAuditLog?.id).toBe('101');

    component.closeViewAuditLogModal();
    expect(component.showViewAuditLogModal).toBe(false);
    expect(component.selectedAuditLog).toBeNull();
  });

  it('handles invalid audit log IDs gracefully', () => {
    component.viewAuditLog('invalid-id');

    expect(component.viewAuditLogError).toBe('Invalid audit log ID.');
    expect(component.selectedAuditLog).toBeNull();
  });

  it('handles backend service errors when fetching logs', () => {
    mockAuditLogsService.getAuditLogs.mockReturnValue(
      throwError(() => ({ error: { message: 'Failed to connect to audit service' } }))
    );

    component.loadAuditLogs();

    expect(component.errorMessage).toBe('Failed to connect to audit service');
    expect(component.auditLogs).toEqual([]);
    expect(component.loading).toBe(false);
  });
});

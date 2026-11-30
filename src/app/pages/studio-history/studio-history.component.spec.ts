import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError, Subject } from 'rxjs';
import { signal } from '@angular/core';
import { StudioHistoryComponent } from './studio-history.component';
import { AuthService } from '../../core/services/auth.service';
import { DeviceService } from '../../core/services/device.service';
import { StudioHistoryService } from '../../core/services/studio-history.service';
import { ToastService } from '../../core/services/toast.service';
import { UserResponse } from '../../models/api.models';
import { mockDevices } from '../../../testing/mocks/device.mock';
import {
  mockPaginatedSessionsResponse,
  mockStudioSessionSummaries,
} from '../../../testing/mocks/studio-history.mock';
import { mockStudioSessionReadingsResponse } from '../../../testing/mocks/telemetry.mock';
import { StudioSessionSummary } from '../../models/studio-history.model';

describe('StudioHistoryComponent', () => {
  let component: StudioHistoryComponent;
  let fixture: ComponentFixture<StudioHistoryComponent>;
  let studioHistoryServiceSpy: jasmine.SpyObj<StudioHistoryService>;
  let deviceServiceSpy: jasmine.SpyObj<DeviceService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let toastSpy: jasmine.SpyObj<ToastService>;

  const regularUser: UserResponse = {
    uuid: '00000000-0000-0000-0000-000000000042',
    pseudonym: 'SUBJ-USR-0042',
    email: 'user@test.com',
    name: 'Normal User',
    role: 'user',
    is_active: true,
  };

  const adminUser: UserResponse = {
    uuid: '00000000-0000-0000-0000-000000000001',
    pseudonym: 'SUBJ-ADM-0001',
    email: 'admin@test.com',
    name: 'Admin Boss',
    role: 'admin',
    is_active: true,
  };

  const currentUserSignal = signal<UserResponse | null>(regularUser);

  beforeEach(async () => {
    currentUserSignal.set(regularUser);

    studioHistoryServiceSpy = jasmine.createSpyObj('StudioHistoryService', [
      'getSessions',
      'getSessionReadings',
      'confirmSession',
      'updateSessionLabel',
      'updateSessionValidation',
      'deleteSession',
      'getAuthors',
    ]);
    studioHistoryServiceSpy.getSessions.and.returnValue(of(mockPaginatedSessionsResponse));
    studioHistoryServiceSpy.getSessionReadings.and.returnValue(of(mockStudioSessionReadingsResponse));
    studioHistoryServiceSpy.confirmSession.and.returnValue(
      of({ ...mockStudioSessionSummaries[1], is_validated: true })
    );
    studioHistoryServiceSpy.updateSessionLabel.and.returnValue(
      of({ ...mockStudioSessionSummaries[0], label: 'run' })
    );
    studioHistoryServiceSpy.deleteSession.and.returnValue(of(undefined));
    studioHistoryServiceSpy.getAuthors.and.returnValue(
      of([
        {
          author_uuid: '00000000-0000-0000-0000-000000000001',
          author_pseudonym: 'SUBJ-USR-0001',
          email: 'admin@healthkicks.org',
          name: 'Admin Boss',
          is_pseudonymized: false,
        },
        {
          author_uuid: '00000000-0000-0000-0000-000000000002',
          author_pseudonym: 'SUBJ-USR-0002',
          email: 'clinician@healthkicks.org',
          name: 'Dr. Clinician',
          is_pseudonymized: false,
        },
      ])
    );

    deviceServiceSpy = jasmine.createSpyObj('DeviceService', ['listDevices']);
    deviceServiceSpy.listDevices.and.returnValue(of(mockDevices));

    authServiceSpy = jasmine.createSpyObj('AuthService', ['logout'], {
      user: currentUserSignal.asReadonly(),
    });

    toastSpy = jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']);

    await TestBed.configureTestingModule({
      imports: [StudioHistoryComponent],
      providers: [
        provideRouter([]),
        { provide: StudioHistoryService, useValue: studioHistoryServiceSpy },
        { provide: DeviceService, useValue: deviceServiceSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: ToastService, useValue: toastSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StudioHistoryComponent);
    component = fixture.componentInstance;
  });

  it('should create and load devices and sessions on init with default params', () => {
    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(deviceServiceSpy.listDevices).toHaveBeenCalled();
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
    });
    expect(component.sessions().length).toBe(3);
    expect(component.total()).toBe(3);
    expect(component.page()).toBe(1);
    expect(component.size()).toBe(20);
    expect(component.devices().length).toBe(2);
  });

  it('formats session durations to at most one decimal place in the history list', () => {
    fixture.detectChanges();
    component.sessions.update((sessions) =>
      sessions.map((session, index) =>
        index === 0 ? { ...session, duration_sec: 3.1999999999999997 } : session
      )
    );
    fixture.detectChanges();

    const content = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(content).toContain('3.2s');
    expect(content).not.toContain('3.1999999999999997s');
  });

  it('should NOT display author column or author filter when role is regular user', () => {
    currentUserSignal.set(regularUser);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#filter-author')).toBeNull();
    expect(compiled.querySelector('.author-col')).toBeNull();
    expect(compiled.querySelector('.author-cell')).toBeNull();
  });

  it('should display author column and author filter when role is admin and load authors', () => {
    currentUserSignal.set(adminUser);
    fixture.detectChanges();

    expect(studioHistoryServiceSpy.getAuthors).toHaveBeenCalled();
    expect(component.authors().length).toBe(2);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#filter-author')).toBeTruthy();
    expect(compiled.querySelector('.author-col')).toBeTruthy();
    const authorCells = compiled.querySelectorAll('.author-cell');
    expect(authorCells.length).toBe(3);
    expect(authorCells[0].textContent).toContain('admin@healthkicks.org');
  });

  describe('getAuthorDisplayName and PII protection', () => {
    it('should strictly format pseudonymized third-party sessions as Patient SUBJ-...', () => {
      const thirdPartySession: StudioSessionSummary = {
        uuid: 'sess-third-party',
        device_id: 'hk-01',
        author_pseudonym: 'SUBJ-X999',
        author_name: 'Patient SUBJ-X999',
        subject_pseudonym: 'SUBJ-X999',
        is_pseudonymized: true,
        label: 'walk',
        sample_count: 300,
        duration_sec: 5,
        created_at: '2026-09-08T10:00:00Z',
        is_validated: true,
        is_hitl: false,
      };

      const displayName = component.getAuthorDisplayName(thirdPartySession);
      expect(displayName).toBe('Patient SUBJ-X999');
      expect(displayName).not.toContain('secret.patient@example.com');
      expect(displayName).not.toContain('9999');
    });

    it('should display own real email/name when not pseudonymized', () => {
      const ownSession: StudioSessionSummary = {
        uuid: 'sess-own',
        device_id: 'hk-01',
        user_email: 'admin@healthkicks.org',
        author_name: 'Admin Boss',
        subject_pseudonym: 'SUBJ-ADM-0001',
        is_pseudonymized: false,
        label: 'walk',
        sample_count: 300,
        duration_sec: 5,
        created_at: '2026-09-08T10:00:00Z',
        is_validated: true,
        is_hitl: false,
      };

      const displayName = component.getAuthorDisplayName(ownSession);
      expect(displayName).toContain('admin@healthkicks.org');
    });
  });

  it('should filter by label, device, pseudonym (for admin), dates, is_validated and reset page to 1', () => {
    currentUserSignal.set(adminUser);
    fixture.detectChanges();

    component.selectedLabel.set('fall_forward');
    component.selectedDeviceId.set('hk-device-0001');
    component.filterPseudonym.set('2');
    component.startDate.set('2026-09-01');
    component.endDate.set('2026-09-10');
    component.sampleCountMin.set(100);
    component.sampleCountMax.set(500);
    component.durationMin.set(2.5);
    component.durationMax.set(10);
    component.selectedValidated.set('true');
    component.onFilterChange();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      label: 'fall_forward',
      device_id: 'hk-device-0001',
      pseudonym: '2',
      start_date: '2026-09-01',
      end_date: '2026-09-10',
      sample_count_min: 100,
      sample_count_max: 500,
      duration_sec_min: 2.5,
      duration_sec_max: 10,
      is_validated: true,
    });
  });

  it('should filter by multiple labels, devices, and authors via multi-select handlers', () => {
    currentUserSignal.set(adminUser);
    fixture.detectChanges();

    component.onLabelsChange(['walk', 'run']);
    expect(component.selectedLabels()).toEqual(['walk', 'run']);
    expect(component.page()).toBe(1);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      label: ['walk', 'run'],
    });

    component.onDeviceIdsChange(['HK-1', 'HK-2']);
    expect(component.selectedDeviceIds()).toEqual(['HK-1', 'HK-2']);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      label: ['walk', 'run'],
      device_id: ['HK-1', 'HK-2'],
    });

    component.onAuthorKeysChange(['SUBJ-001', 'SUBJ-002']);
    expect(component.selectedAuthorKeys()).toEqual(['SUBJ-001', 'SUBJ-002']);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      label: ['walk', 'run'],
      device_id: ['HK-1', 'HK-2'],
      pseudonym: ['SUBJ-001', 'SUBJ-002'],
    });
  });

  it('should filter by is_validated=false when pending is selected', () => {
    fixture.detectChanges();

    component.selectedValidated.set('false');
    component.onFilterChange();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      is_validated: false,
    });
  });

  it('should filter by is_hitl=true when HITL only is selected', () => {
    fixture.detectChanges();

    component.selectedHitl.set('true');
    component.onFilterChange();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      is_hitl: true,
    });
  });

  it('should filter by is_hitl=false when standard only is selected', () => {
    fixture.detectChanges();

    component.selectedHitl.set('false');
    component.onFilterChange();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      is_hitl: false,
    });
  });

  it('should filter by classification when edge_ai or research is selected', () => {
    fixture.detectChanges();

    component.selectedClassification.set('edge_ai');
    component.onFilterChange();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      classification: 'edge_ai',
    });

    component.selectedClassification.set('research');
    component.onFilterChange();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      classification: 'research',
    });
  });

  it('should display HITL badges in mobile cards and table rows', () => {
    const sessionsWithHitl: StudioSessionSummary[] = [
      { ...mockStudioSessionSummaries[0], is_hitl: false },
      { ...mockStudioSessionSummaries[1], is_hitl: true },
    ];
    studioHistoryServiceSpy.getSessions.and.returnValue(of({
      items: sessionsWithHitl,
      total: 2,
      page: 1,
      size: 20,
    }));

    component.loadSessions();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const hitlBadges = compiled.querySelectorAll('[data-testid="badge-hitl"]');
    const mobileHitlBadges = compiled.querySelectorAll('[data-testid="mobile-badge-hitl"]');

    expect(hitlBadges.length).toBe(1);
    expect(mobileHitlBadges.length).toBe(1);
  });

  it('should display status badges in table and drawer', () => {
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const validatedBadges = compiled.querySelectorAll('[data-testid="badge-validated"]');
    const pendingBadges = compiled.querySelectorAll('[data-testid="badge-pending"]');

    expect(validatedBadges.length).toBe(2);
    expect(pendingBadges.length).toBe(1);

    // Open pending session (sess-002) in drawer
    component.openInspection(mockStudioSessionSummaries[1]);
    fixture.detectChanges();

    const drawerPendingBadge = compiled.querySelector('[data-testid="inspection-badge-pending"]');
    expect(drawerPendingBadge).toBeTruthy();

    const drawerConfirmBtn = compiled.querySelector('#drawer-confirm-btn');
    expect(drawerConfirmBtn).toBeTruthy();
  });

  it('should update session and list when confirmed from inspection child component', () => {
    fixture.detectChanges();

    component.openInspection(mockStudioSessionSummaries[1]);
    fixture.detectChanges();

    const confirmedSession = { ...mockStudioSessionSummaries[1], is_validated: true };
    component.onSessionConfirmedFromInspection(confirmedSession);

    expect(component.inspectingSession()?.is_validated).toBeTrue();
    expect(component.sessions().find((s) => s.uuid === 'sess-002')?.is_validated).toBeTrue();
  });

  it('reloads the active status filter when a session becomes pending again', () => {
    fixture.detectChanges();
    component.selectedValidated.set('true');

    const pendingSession = { ...mockStudioSessionSummaries[0], is_validated: false };
    component.onSessionUpdatedFromInspection(pendingSession);

    expect(component.inspectingSession()?.is_validated).toBeFalse();
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
      is_validated: true,
    });
  });

  it('should reset filters including status and reload sessions', () => {
    fixture.detectChanges();

    component.selectedLabel.set('stairs');
    component.selectedDeviceId.set('hk-device-0002');
    component.startDate.set('2026-09-01');
    component.endDate.set('2026-09-10');
    component.sampleCountMin.set(100);
    component.sampleCountMax.set(500);
    component.durationMin.set(2.5);
    component.durationMax.set(10);
    component.selectedValidated.set('true');
    component.resetFilters();

    expect(component.selectedLabel()).toBe('');
    expect(component.selectedDeviceId()).toBe('');
    expect(component.filterPseudonym()).toBe('');
    expect(component.startDate()).toBe('');
    expect(component.endDate()).toBe('');
    expect(component.sampleCountMin()).toBeNull();
    expect(component.sampleCountMax()).toBeNull();
    expect(component.durationMin()).toBeNull();
    expect(component.durationMax()).toBeNull();
    expect(component.selectedValidated()).toBe('all');
    expect(component.selectedHitl()).toBe('all');
    expect(component.page()).toBe(1);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
    });
  });

  it('triggers refresh and reload sessions when clicking the refresh button', () => {
    fixture.detectChanges();
    studioHistoryServiceSpy.getSessions.mockClear();

    const refreshBtn = fixture.nativeElement.querySelector('[data-testid="refresh-studio-history-btn"]');
    expect(refreshBtn).toBeTruthy();
    refreshBtn.click();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalled();
  });

  it('renders IMU sample and duration range filters on desktop and mobile', () => {
    fixture.detectChanges();
    component.showMobileFilters.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[data-testid="filter-sample-count-min"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="filter-sample-count-max"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="filter-duration-min"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="filter-duration-max"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="mobile-filter-sample-count-min"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="mobile-filter-sample-count-max"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="mobile-filter-duration-min"]')).not.toBeNull();
    expect(compiled.querySelector('[data-testid="mobile-filter-duration-max"]')).not.toBeNull();
  });

  it('should handle pagination: next page, previous page and page size change', () => {
    const page2Cursor = 'opaque-page-2-cursor';
    const page1Sessions = mockStudioSessionSummaries.slice(0, 2);
    const page2Sessions = [mockStudioSessionSummaries[2]];
    studioHistoryServiceSpy.getSessions.and.callFake((params) => {
      const isSecondPage = params?.cursor === page2Cursor;
      return of({
        ...mockPaginatedSessionsResponse,
        items: isSecondPage ? page2Sessions : page1Sessions,
        total: 50,
        page: params?.page ?? 1,
        size: params?.size ?? 20,
        next_cursor: isSecondPage ? null : page2Cursor,
      });
    });
    fixture.detectChanges();

    expect(component.totalPages()).toBe(3);
    expect(component.sessions()).toEqual(page1Sessions);

    component.goToPage(2);
    expect(component.page()).toBe(2);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 2,
      size: 20,
      cursor: page2Cursor,
    });
    expect(component.sessions()).toEqual(page2Sessions);

    component.onPageSizeChange(50);
    expect(component.size()).toBe(50);
    expect(component.page()).toBe(1);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 50,
    });
  });

  it('should navigate to first and last page via first and last buttons', () => {
    studioHistoryServiceSpy.getSessions.and.callFake((params) => {
      return of({
        ...mockPaginatedSessionsResponse,
        items: mockStudioSessionSummaries,
        total: 60,
        page: params?.page ?? 1,
        size: params?.size ?? 20,
      });
    });

    fixture.detectChanges();
    component.goToPage(2);
    fixture.detectChanges();

    expect(component.page()).toBe(2);
    expect(component.totalPages()).toBe(3);

    const compiled = fixture.nativeElement as HTMLElement;
    const firstBtn = compiled.querySelector('#first-page-btn') as HTMLButtonElement;
    const lastBtn = compiled.querySelector('#last-page-btn') as HTMLButtonElement;
    expect(firstBtn).toBeTruthy();
    expect(lastBtn).toBeTruthy();
    expect(firstBtn.disabled).toBeFalse();
    expect(lastBtn.disabled).toBeFalse();

    // Click last page button
    lastBtn.click();
    fixture.detectChanges();
    expect(component.page()).toBe(3);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 3,
      size: 20,
    });
    expect(lastBtn.disabled).toBeTrue();
    expect(firstBtn.disabled).toBeFalse();

    // Click first page button
    firstBtn.click();
    fixture.detectChanges();
    expect(component.page()).toBe(1);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 1,
      size: 20,
    });
    expect(firstBtn.disabled).toBeTrue();
    expect(lastBtn.disabled).toBeFalse();
  });

  it('should navigate to page when user inputs page number directly', () => {
    studioHistoryServiceSpy.getSessions.and.callFake((params) => {
      return of({
        ...mockPaginatedSessionsResponse,
        items: mockStudioSessionSummaries,
        total: 100,
        page: params?.page ?? 1,
        size: params?.size ?? 20,
      });
    });

    fixture.detectChanges();
    expect(component.page()).toBe(1);
    expect(component.totalPages()).toBe(5);

    const compiled = fixture.nativeElement as HTMLElement;
    const pageInput = compiled.querySelector('#direct-page-input') as HTMLInputElement;
    expect(pageInput).toBeTruthy();
    expect(pageInput.value).toBe('1');

    // Enter page 4
    pageInput.value = '4';
    pageInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component.page()).toBe(4);
    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith({
      page: 4,
      size: 20,
    });

    // Enter out-of-bounds page: should revert to current page
    pageInput.value = '999';
    pageInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(pageInput.value).toBe('4');
    expect(component.page()).toBe(4);
  });

  it('should open inspection drawer and render inspection component with active session', () => {
    fixture.detectChanges();

    const targetSession = mockStudioSessionSummaries[0];
    component.openInspection(targetSession);
    fixture.detectChanges();

    expect(component.inspectingSession()).toEqual(targetSession);

    const compiled = fixture.nativeElement as HTMLElement;
    const drawer = compiled.querySelector('#inspection-drawer');
    expect(drawer).toBeTruthy();

    const inspectionComponent = compiled.querySelector('app-studio-inspection');
    expect(inspectionComponent).toBeTruthy();

    // Close drawer
    component.closeInspection();
    fixture.detectChanges();
    expect(component.inspectingSession()).toBeNull();
    expect(compiled.querySelector('#inspection-drawer')).toBeNull();
  });

  it('should navigate between previous and next sessions in inspection drawer', () => {
    fixture.detectChanges();

    // Open first session (sess-001)
    component.openInspection(mockStudioSessionSummaries[0]);
    fixture.detectChanges();

    expect(component.currentSessionIndex()).toBe(0);
    expect(component.hasPreviousSession()).toBeFalse();
    expect(component.hasNextSession()).toBeTrue();

    // Next session
    component.goToNextSession();
    fixture.detectChanges();

    expect(component.inspectingSession()?.uuid).toBe('sess-002');
    expect(component.currentSessionIndex()).toBe(1);
    expect(component.hasPreviousSession()).toBeTrue();
    expect(component.hasNextSession()).toBeTrue();

    // Next session again
    component.goToNextSession();
    fixture.detectChanges();

    expect(component.inspectingSession()?.uuid).toBe('sess-003');
    expect(component.currentSessionIndex()).toBe(2);
    expect(component.hasPreviousSession()).toBeTrue();
    expect(component.hasNextSession()).toBeFalse();

    // Previous session
    component.goToPreviousSession();
    fixture.detectChanges();

    expect(component.inspectingSession()?.uuid).toBe('sess-002');
    expect(component.currentSessionIndex()).toBe(1);

    // Escape closes drawer
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.inspectingSession()).toBeNull();
  });

  it('should not skip the new first row when validating the first row while pending filter is active', () => {
    const pendingSessions: StudioSessionSummary[] = [
      { ...mockStudioSessionSummaries[0], uuid: 'sess-001', is_validated: false },
      { ...mockStudioSessionSummaries[1], uuid: 'sess-002', is_validated: false },
      { ...mockStudioSessionSummaries[2], uuid: 'sess-003', is_validated: false },
    ];
    studioHistoryServiceSpy.getSessions.and.returnValue(
      of({
        items: pendingSessions,
        total: 3,
        page: 1,
        size: 20,
      })
    );

    component.selectedValidated.set('false');
    component.loadSessions();
    fixture.detectChanges();

    // Inspect row 1 (index 0: sess-001)
    component.openInspection(pendingSessions[0]);
    fixture.detectChanges();
    expect(component.currentSessionIndex()).toBe(0);

    // Prepare mock for reload after sess-001 is validated and evicted from pending list
    studioHistoryServiceSpy.getSessions.and.returnValue(
      of({
        items: [pendingSessions[1], pendingSessions[2]],
        total: 2,
        page: 1,
        size: 20,
      })
    );

    // Validate sess-001 from inspection drawer
    component.onSessionConfirmedFromInspection({
      ...pendingSessions[0],
      is_validated: true,
    });
    fixture.detectChanges();

    // sess-001 is evicted: currentSessionIndex shifts to -1 so nextIdx = 0 (sess-002, new row 1)
    expect(component.isInspectingSessionEvicted()).toBeTrue();
    expect(component.currentSessionIndex()).toBe(-1);
    expect(component.hasPreviousSession()).toBeFalse();
    expect(component.hasNextSession()).toBeTrue();

    // Clicking "Next" selects sess-002 (new row 1, old row 2) instead of skipping to sess-003
    component.goToNextSession();
    fixture.detectChanges();

    expect(component.inspectingSession()?.uuid).toBe('sess-002');
    expect(component.currentSessionIndex()).toBe(0);
  });

  it('should navigate accurately to both previous and next rows when a middle row is evicted by status filter', () => {
    const pendingSessions: StudioSessionSummary[] = [
      { ...mockStudioSessionSummaries[0], uuid: 'sess-001', is_validated: false },
      { ...mockStudioSessionSummaries[1], uuid: 'sess-002', is_validated: false },
      { ...mockStudioSessionSummaries[2], uuid: 'sess-003', is_validated: false },
    ];
    studioHistoryServiceSpy.getSessions.and.returnValue(
      of({
        items: pendingSessions,
        total: 3,
        page: 1,
        size: 20,
      })
    );

    component.selectedValidated.set('false');
    component.loadSessions();
    fixture.detectChanges();

    // Inspect row 2 (index 1: sess-002)
    component.openInspection(pendingSessions[1]);
    fixture.detectChanges();
    expect(component.currentSessionIndex()).toBe(1);

    // Reload after sess-002 is validated: remaining list is [sess-001, sess-003]
    studioHistoryServiceSpy.getSessions.and.returnValue(
      of({
        items: [pendingSessions[0], pendingSessions[2]],
        total: 2,
        page: 1,
        size: 20,
      })
    );

    component.onSessionConfirmedFromInspection({
      ...pendingSessions[1],
      is_validated: true,
    });
    fixture.detectChanges();

    expect(component.isInspectingSessionEvicted()).toBeTrue();
    expect(component.currentSessionIndex()).toBe(0);
    expect(component.hasPreviousSession()).toBeTrue();
    expect(component.hasNextSession()).toBeTrue();

    // Clicking "Next" opens sess-003 (now at index 1)
    component.goToNextSession();
    fixture.detectChanges();
    expect(component.inspectingSession()?.uuid).toBe('sess-003');
    expect(component.currentSessionIndex()).toBe(1);

    // Re-simulate eviction of sess-002 at index 1 to test "Previous"
    component.sessions.set(pendingSessions);
    component.openInspection(pendingSessions[1]);
    component.onSessionConfirmedFromInspection({
      ...pendingSessions[1],
      is_validated: true,
    });
    fixture.detectChanges();

    // Clicking "Previous" opens sess-001 (at index 0)
    component.goToPreviousSession();
    fixture.detectChanges();
    expect(component.inspectingSession()?.uuid).toBe('sess-001');
    expect(component.currentSessionIndex()).toBe(0);
  });

  it('should navigate across pages when reaching the boundary of the current page list', () => {
    studioHistoryServiceSpy.getSessions.and.returnValue(
      of({ ...mockPaginatedSessionsResponse, next_cursor: 'cursor-page-2' })
    );
    fixture.detectChanges();

    const page1Sessions = [mockStudioSessionSummaries[0], mockStudioSessionSummaries[1]];
    const page2Sessions = [mockStudioSessionSummaries[2]];

    component.total.set(3);
    component.size.set(2);
    component.page.set(1);
    component.sessions.set(page1Sessions);

    // Inspect the last session of page 1
    component.openInspection(page1Sessions[1]);
    fixture.detectChanges();

    expect(component.currentSessionIndex()).toBe(1);
    expect(component.hasNextSession()).toBeTrue();

    // Prepare mock for page 2 load
    studioHistoryServiceSpy.getSessions.and.returnValue(
      of({
        items: page2Sessions,
        total: 3,
        page: 2,
        size: 2,
      })
    );

    // Navigate next across page boundary
    component.goToNextSession();
    fixture.detectChanges();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalled();
    expect(component.page()).toBe(2);
    expect(component.inspectingSession()?.uuid).toBe(page2Sessions[0].uuid);
    expect(component.hasPreviousSession()).toBeTrue();
    expect(component.hasNextSession()).toBeFalse();

    // Prepare mock for page 1 load
    studioHistoryServiceSpy.getSessions.and.returnValue(
      of({
        items: page1Sessions,
        total: 3,
        page: 1,
        size: 2,
      })
    );

    // Navigate previous across page boundary
    component.goToPreviousSession();
    fixture.detectChanges();

    expect(component.page()).toBe(1);
    // Should have selected the LAST session of page 1
    expect(component.inspectingSession()?.uuid).toBe(page1Sessions[1].uuid);
  });

  it('should update session and list when label is updated from inspection child component', () => {
    fixture.detectChanges();

    const targetSession = mockStudioSessionSummaries[0];
    component.openInspection(targetSession);
    fixture.detectChanges();

    const updatedSession = { ...targetSession, label: 'run' };
    component.onSessionUpdatedFromInspection(updatedSession);

    expect(component.inspectingSession()?.label).toBe('run');
    expect(component.sessions().find((s) => s.uuid === 'sess-001')?.label).toBe('run');
  });

  it('should delete session from inspection child component, update list and close drawer', () => {
    fixture.detectChanges();

    const targetSession = mockStudioSessionSummaries[0];
    component.openInspection(targetSession);
    fixture.detectChanges();

    component.onSessionDeletedFromInspection('sess-001');

    expect(component.inspectingSession()).toBeNull();
    expect(component.sessions().some((s) => s.uuid === 'sess-001')).toBeFalse();
    expect(component.total()).toBe(2);
  });

  it('should delete session directly from list via row delete button without loading IMU readings', () => {
    fixture.detectChanges();

    // Reset spy calls to be certain getSessionReadings was not called
    studioHistoryServiceSpy.getSessionReadings.calls.reset();

    const targetSession = mockStudioSessionSummaries[1]; // sess-002
    component.promptDeleteSession(targetSession);
    fixture.detectChanges();

    expect(component.sessionToDelete()).toEqual(targetSession);
    expect(component.inspectingSession()).toBeNull();
    expect(studioHistoryServiceSpy.getSessionReadings).not.toHaveBeenCalled();

    const compiled = fixture.nativeElement as HTMLElement;
    const confirmBtn = compiled.querySelector('[data-testid="confirm-modal-delete-btn"]') as HTMLButtonElement;
    expect(confirmBtn).toBeTruthy();

    confirmBtn.click();
    fixture.detectChanges();

    expect(studioHistoryServiceSpy.deleteSession).toHaveBeenCalledWith('sess-002');
    expect(toastSpy.info).toHaveBeenCalled();
    expect(component.sessionToDelete()).toBeNull();
    expect(component.sessions().some((s) => s.uuid === 'sess-002')).toBeFalse();
    expect(component.total()).toBe(2);
    expect(studioHistoryServiceSpy.getSessionReadings).not.toHaveBeenCalled();
  });

  it('should allow confirming multiple deletions in parallel without modal confirm button being disabled', () => {
    // Return a delayed observable for the first deletion to simulate in-flight request
    const pendingSubject = new Subject<void>();
    studioHistoryServiceSpy.deleteSession.and.callFake((id: string) => {
      if (id === 'sess-001') {
        return pendingSubject.asObservable();
      }
      return of(undefined);
    });

    fixture.detectChanges();

    // 1. Trigger deletion for first session (sess-001)
    component.promptDeleteSession(mockStudioSessionSummaries[0]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const confirmBtn1 = compiled.querySelector('[data-testid="confirm-modal-delete-btn"]') as HTMLButtonElement;
    expect(confirmBtn1.disabled).toBeFalse();

    confirmBtn1.click();
    fixture.detectChanges();

    expect(component.sessionToDelete()).toBeNull();
    expect(component.isDeletingSession()).toBeTrue();
    expect(component.sessions().some((s) => s.uuid === 'sess-001')).toBeFalse();

    // 2. Immediately trigger deletion for second session (sess-002) while sess-001 is still in flight
    component.promptDeleteSession(mockStudioSessionSummaries[1]);
    fixture.detectChanges();

    const confirmBtn2 = compiled.querySelector('[data-testid="confirm-modal-delete-btn"]') as HTMLButtonElement;
    expect(confirmBtn2).toBeTruthy();
    expect(confirmBtn2.disabled).toBeFalse();

    confirmBtn2.click();
    fixture.detectChanges();

    expect(studioHistoryServiceSpy.deleteSession).toHaveBeenCalledWith('sess-002');
    expect(component.sessions().some((s) => s.uuid === 'sess-002')).toBeFalse();

    // Complete first deletion
    pendingSubject.next();
    pendingSubject.complete();
    fixture.detectChanges();

    expect(component.isDeletingSession()).toBeFalse();
  });

  it('should cancel direct list deletion when cancel button or escape key is pressed', () => {
    fixture.detectChanges();

    const targetSession = mockStudioSessionSummaries[0];
    component.promptDeleteSession(targetSession);
    fixture.detectChanges();

    expect(component.sessionToDelete()).toEqual(targetSession);

    // Cancel via method
    component.cancelPromptDelete();
    expect(component.sessionToDelete()).toBeNull();

    // Re-prompt and cancel via Escape
    component.promptDeleteSession(targetSession);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(component.sessionToDelete()).toBeNull();
    expect(studioHistoryServiceSpy.deleteSession).not.toHaveBeenCalled();
  });

  it('should handle sessions loading error gracefully', () => {
    studioHistoryServiceSpy.getSessions.and.returnValue(
      throwError(() => ({ status: 500, error: { detail: 'Erreur base de données' } }))
    );

    component.loadSessions();

    expect(component.isLoading()).toBeFalse();
    expect(component.errorMessage()).toBe('Erreur base de données');
  });

  it('should style idle sessions with slate badge and allow filtering by idle', () => {
    fixture.detectChanges();

    // Check badge class
    const idleBadge = component.getLabelBadgeClass('idle');
    expect(idleBadge).toContain('bg-slate-100');
    expect(idleBadge).toContain('text-slate-800');

    // Check predefinedLabels has idle
    const idleDef = component.predefinedLabels.find((l) => l.id === 'idle');
    expect(idleDef).toBeDefined();
    expect(idleDef?.icon).toBe('⏸️');

    // Filter by idle
    component.selectedLabel.set('idle');
    component.onFilterChange();

    expect(studioHistoryServiceSpy.getSessions).toHaveBeenCalledWith(
      jasmine.objectContaining({
        label: 'idle',
        page: 1,
        size: 20,
      })
    );
  });

  it('should format standard labels with translation and custom labels as raw strings without prefix', () => {
    fixture.detectChanges();

    // Standard labels
    expect(component.getLabelDisplayName('walk')).toBe('Marche');
    expect(component.getLabelDisplayName('run')).toBe('Course');
    expect(component.getLabelDisplayName('idle')).toBe('Immobile / Repos');

    // Custom labels
    expect(component.getLabelDisplayName('test')).toBe('test');
    expect(component.getLabelDisplayName('custom_sprint')).toBe('custom_sprint');
    expect(component.getLabelDisplayName('')).toBe('');

    // In rendered table
    component.sessions.set([
      {
        uuid: 'sess-custom',
        device_id: 'hk-esp32-001',
        label: 'test_movement',
        sample_count: 50,
        duration_sec: 1.0,
        created_at: '2026-09-18T10:00:00Z',
        is_validated: false,
        is_hitl: false,
        is_pseudonymized: true,
      },
    ]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('test_movement');
    expect(compiled.textContent).not.toContain('studio.labels.test_movement');
  });

  it('should render mobile session cards and allow inspecting a session from mobile view', () => {
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const mobileCard = compiled.querySelector('[data-testid="mobile-session-card-sess-001"]') as HTMLElement;
    expect(mobileCard).toBeTruthy();

    const mobileInspectBtn = compiled.querySelector('#inspect-mobile-btn-sess-001') as HTMLButtonElement;
    expect(mobileInspectBtn).toBeTruthy();

    spyOn(component, 'openInspection').and.callThrough();
    mobileInspectBtn.click();
    fixture.detectChanges();

    expect(component.openInspection).toHaveBeenCalledWith(mockStudioSessionSummaries[0]);
    expect(component.inspectingSession()?.uuid).toBe('sess-001');
  });

  it('should toggle mobile filters panel', () => {
    fixture.detectChanges();

    expect(component.showMobileFilters()).toBeFalse();
    const toggleBtn = fixture.nativeElement.querySelector('#toggle-mobile-filters-btn') as HTMLButtonElement;
    expect(toggleBtn).toBeTruthy();

    toggleBtn.click();
    fixture.detectChanges();

    expect(component.showMobileFilters()).toBeTrue();
    expect(fixture.nativeElement.querySelector('#mobile-filter-validated')).toBeTruthy();
  });

  it('should add overflow-hidden to document.body when drawer is open and remove it when closed or destroyed', () => {
    fixture.detectChanges();

    expect(document.body.classList.contains('overflow-hidden')).toBeFalse();

    // Open drawer
    component.openInspection(mockStudioSessionSummaries[0]);
    fixture.detectChanges();

    expect(document.body.classList.contains('overflow-hidden')).toBeTrue();

    // Close drawer
    component.closeInspection();
    fixture.detectChanges();

    expect(document.body.classList.contains('overflow-hidden')).toBeFalse();

    // Reopen and destroy fixture
    component.openInspection(mockStudioSessionSummaries[0]);
    fixture.detectChanges();
    expect(document.body.classList.contains('overflow-hidden')).toBeTrue();

    fixture.destroy();
    expect(document.body.classList.contains('overflow-hidden')).toBeFalse();
  });

  it('should render experimental tag for custom sessions in mobile cards and desktop table', () => {
    const customSession: StudioSessionSummary = {
      ...mockStudioSessionSummaries[0],
      uuid: 'sess-custom-99',
      label: 'breakdance',
    };
    studioHistoryServiceSpy.getSessions.and.returnValue(of({
      items: [customSession],
      total: 1,
      page: 1,
      size: 20,
      pages: 1,
    }));

    component.loadSessions();
    fixture.detectChanges();

    expect(component.isCustomStudioLabel('breakdance')).toBeTrue();
    expect(component.getLabelIcon('breakdance')).toBe('🧪');
    expect(component.getLabelBadgeClass('breakdance')).toContain('purple');

    const compiled = fixture.nativeElement as HTMLElement;
    const mobileCustomBadge = compiled.querySelector('[data-testid="mobile-card-custom-badge"]');
    expect(mobileCustomBadge).toBeTruthy();
    expect(mobileCustomBadge?.textContent).toContain('🧪');

    const tableCustomBadge = compiled.querySelector('[data-testid="table-row-custom-badge"]');
    expect(tableCustomBadge).toBeFalsy();
    const tableResearchBadge = compiled.querySelector('[data-testid="table-badge-research"]');
    expect(tableResearchBadge).toBeTruthy();
  });
});



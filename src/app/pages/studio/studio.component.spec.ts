import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { StudioComponent } from './studio.component';
import { DeviceService } from '../../core/services/device.service';
import { StudioService } from '../../core/services/studio.service';
import { StudioHistoryService } from '../../core/services/studio-history.service';
import { ToastService } from '../../core/services/toast.service';
import { mockDevices } from '../../../testing/mocks/device.mock';
import { DeviceResponse } from '../../models/api.models';
import {
  mockStudioStartResponse,
  mockStudioSessionReadingsResponse,
  mockImuReadings,
  mockStudioDatasetStats,
} from '../../../testing/mocks/telemetry.mock';
import { mockStudioSessionSummaries } from '../../../testing/mocks/studio-history.mock';

const mockOnlineDevices: DeviceResponse[] = mockDevices.map((d) => ({
  ...d,
  status: 'online',
}));

describe('StudioComponent', () => {
  let component: StudioComponent;
  let fixture: ComponentFixture<StudioComponent>;
  let deviceServiceSpy: jasmine.SpyObj<DeviceService>;
  let studioServiceSpy: jasmine.SpyObj<StudioService>;
  let studioHistoryServiceSpy: jasmine.SpyObj<StudioHistoryService>;
  let toastSpy: jasmine.SpyObj<ToastService>;
  let router: Router;

  beforeEach(async () => {
    localStorage.clear();
    deviceServiceSpy = jasmine.createSpyObj('DeviceService', ['listDevices']);
    deviceServiceSpy.listDevices.and.returnValue(of(mockDevices));

    studioServiceSpy = jasmine.createSpyObj('StudioService', [
      'startStudioSession',
      'getSessionReadings',
      'deleteSessionReadings',
      'getStudioStats',
    ]);
    studioServiceSpy.startStudioSession.and.returnValue(of(mockStudioStartResponse));
    studioServiceSpy.getSessionReadings.and.returnValue(of(mockStudioSessionReadingsResponse));
    studioServiceSpy.deleteSessionReadings.and.returnValue(of(undefined));
    studioServiceSpy.getStudioStats.and.returnValue(of(mockStudioDatasetStats));

    studioHistoryServiceSpy = jasmine.createSpyObj('StudioHistoryService', [
      'confirmSession',
      'deleteSession',
    ]);
    studioHistoryServiceSpy.confirmSession.and.returnValue(
      of({ ...mockStudioSessionSummaries[0], id: 'sess-abc-12345', is_validated: true })
    );
    studioHistoryServiceSpy.deleteSession.and.returnValue(of(undefined));

    toastSpy = jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']);

    await TestBed.configureTestingModule({
      imports: [StudioComponent],
      providers: [
        provideRouter([]),
        { provide: DeviceService, useValue: deviceServiceSpy },
        { provide: StudioService, useValue: studioServiceSpy },
        { provide: StudioHistoryService, useValue: studioHistoryServiceSpy },
        { provide: ToastService, useValue: toastSpy },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(StudioComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    component.ngOnDestroy();
    localStorage.clear();
  });

  it('should create and load devices on init, pre-selecting the first online device when localStorage is empty', () => {
    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(deviceServiceSpy.listDevices).toHaveBeenCalled();
    expect(component.devices()).toEqual(mockDevices);
    expect(component.selectedDeviceId()).toBe('hk-device-0001');
    expect(localStorage.getItem('healthkicks_selected_device_id')).toBe('hk-device-0001');
    expect(component.selectedDevice()).toEqual(mockDevices[0]);
    expect(component.state()).toBe('idle');
  });

  it('should filter out offline devices from onlineDevices computed signal', () => {
    fixture.detectChanges();

    expect(component.devices().length).toBe(2);
    expect(component.onlineDevices().length).toBe(1);
    expect(component.onlineDevices()[0].device_id).toBe('hk-device-0001');
    expect(component.onlineDevices()[0].status).toBe('online');
  });

  it('should fallback to first online device if device saved in localStorage is offline', () => {
    localStorage.setItem('healthkicks_selected_device_id', 'hk-device-0002');

    fixture.detectChanges();

    expect(component.selectedDeviceId()).toBe('hk-device-0001');
    expect(component.selectedDevice()?.device_id).toBe('hk-device-0001');
  });

  it('should pre-select device saved in localStorage if present and online', () => {
    deviceServiceSpy.listDevices.and.returnValue(of(mockOnlineDevices));
    localStorage.setItem('healthkicks_selected_device_id', 'hk-device-0002');

    fixture = TestBed.createComponent(StudioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.selectedDeviceId()).toBe('hk-device-0002');
    expect(component.selectedDevice()?.device_id).toBe('hk-device-0002');
  });

  it('should update selectedDeviceId, save to localStorage and call startStudioSession with selected online device', () => {
    deviceServiceSpy.listDevices.and.returnValue(of(mockOnlineDevices));
    fixture = TestBed.createComponent(StudioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    // Select second device (HK-2)
    component.onDeviceSelect('hk-device-0002');
    expect(component.selectedDeviceId()).toBe('hk-device-0002');
    expect(localStorage.getItem('healthkicks_selected_device_id')).toBe('hk-device-0002');
    expect(component.selectedDevice()?.device_id).toBe('hk-device-0002');

    // Launch capture
    component.startCapture();

    expect(studioServiceSpy.startStudioSession).toHaveBeenCalledWith('hk-device-0002', jasmine.objectContaining({
      label: 'walk',
      duration_sec: 5,
    }));
    expect(component.state()).toBe('countdown');
  });

  it('should prevent startSession if selected device is offline and show toast error', () => {
    fixture.detectChanges();

    component.selectedDeviceId.set('hk-device-0002'); // offline in mockDevices
    component.startSession();

    expect(toastSpy.error).toHaveBeenCalledWith("L'équipement sélectionné n'est pas en ligne. Veuillez choisir un équipement connecté.");
    expect(studioServiceSpy.startStudioSession).not.toHaveBeenCalled();
    expect(component.state()).toBe('idle');
  });

  it('should filter online devices via autocomplete search query', () => {
    deviceServiceSpy.listDevices.and.returnValue(of(mockOnlineDevices));
    fixture = TestBed.createComponent(StudioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.filteredOnlineDevices().length).toBe(2);

    // Search by name
    component.deviceSearchQuery.set('Marie');
    expect(component.filteredOnlineDevices().length).toBe(1);
    expect(component.filteredOnlineDevices()[0].device_id).toBe('hk-device-0001');

    // Search by device_id
    component.deviceSearchQuery.set('0002');
    expect(component.filteredOnlineDevices().length).toBe(1);
    expect(component.filteredOnlineDevices()[0].device_id).toBe('hk-device-0002');

    // Search non-matching
    component.deviceSearchQuery.set('inexistant');
    expect(component.filteredOnlineDevices().length).toBe(0);
  });

  it('should toggle, open, and close device dropdown and select via selectDevice()', () => {
    deviceServiceSpy.listDevices.and.returnValue(of(mockOnlineDevices));
    fixture = TestBed.createComponent(StudioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.isDeviceDropdownOpen()).toBeFalse();

    component.toggleDeviceDropdown();
    expect(component.isDeviceDropdownOpen()).toBeTrue();

    component.closeDeviceDropdown();
    expect(component.isDeviceDropdownOpen()).toBeFalse();

    component.openDeviceDropdown();
    expect(component.isDeviceDropdownOpen()).toBeTrue();

    component.deviceSearchQuery.set('test');
    component.selectDevice('hk-device-0002');
    expect(component.selectedDeviceId()).toBe('hk-device-0002');
    expect(component.isDeviceDropdownOpen()).toBeFalse();
    expect(component.deviceSearchQuery()).toBe('');
  });

  it('should not allow opening device dropdown when not in idle state', () => {
    fixture.detectChanges();
    component.state.set('recording');

    component.openDeviceDropdown();
    expect(component.isDeviceDropdownOpen()).toBeFalse();

    component.toggleDeviceDropdown();
    expect(component.isDeviceDropdownOpen()).toBeFalse();
  });

  it('should render a single searchable device select button without obsolete status badge', () => {
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const selectBtn = compiled.querySelector('#device-select-btn');
    expect(selectBtn).toBeTruthy();

    // Verify there is only one device select control (no native select)
    const nativeSelect = compiled.querySelector('#device-select');
    expect(nativeSelect).toBeNull();

    // Verify redundant status badge in target device bar has been removed
    const statusLabel = Array.from(compiled.querySelectorAll('span')).find(
      (el) => el.textContent?.includes('studio.status_label') || el.textContent?.includes('Statut :'),
    );
    expect(statusLabel).toBeUndefined();
  });

  it('should compute effectiveLabel accurately with predefined and custom labels', () => {
    fixture.detectChanges();

    // Default label is walk
    expect(component.effectiveLabel()).toBe('walk');

    // Select idle activity pastille
    component.selectLabel('idle');
    expect(component.selectedLabel()).toBe('idle');
    expect(component.effectiveLabel()).toBe('idle');

    // Select another predefined label
    component.selectLabel('fall_forward');
    expect(component.effectiveLabel()).toBe('fall_forward');

    // Custom label overrides predefined
    component.customLabel.set('  escalier_rapide  ');
    expect(component.effectiveLabel()).toBe('escalier_rapide');

    // Resetting custom label restores predefined
    component.customLabel.set('');
    expect(component.effectiveLabel()).toBe('fall_forward');
  });

  it('should allow selecting idle activity pastille and dispatch capture with label idle', () => {
    deviceServiceSpy.listDevices.and.returnValue(of(mockOnlineDevices));
    fixture = TestBed.createComponent(StudioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    // Verify predefinedLabels includes idle
    const idleDef = component.predefinedLabels.find((l) => l.id === 'idle');
    expect(idleDef).toBeDefined();
    expect(idleDef?.name).toBe('Immobile / Repos');
    expect(idleDef?.icon).toBe('⏸️');

    // Select idle pastille
    component.selectLabel('idle');
    expect(component.selectedLabel()).toBe('idle');
    expect(component.effectiveLabel()).toBe('idle');

    // Launch capture
    component.startCapture();

    expect(studioServiceSpy.startStudioSession).toHaveBeenCalledWith('hk-device-0001', jasmine.objectContaining({
      label: 'idle',
      duration_sec: 5,
    }));
    expect(component.state()).toBe('countdown');
  });

  it('should read count for idle label from dataset stats', () => {
    fixture.detectChanges();

    component.datasetStats.set({
      total_sessions: 15,
      by_label: { idle: 7, walk: 8 },
    });

    expect(component.getCountForLabel('idle')).toBe(7);
    expect(component.getCountForLabel('walk')).toBe(8);
    expect(component.getCountForLabel('run')).toBe(0);
  });

  it('should handle device loading error gracefully', () => {
    deviceServiceSpy.listDevices.and.returnValue(
      throwError(() => ({ status: 500, error: { detail: 'Erreur serveur' } }))
    );

    component.loadDevices();

    expect(component.devicesError()).toBeTrue();
    expect(toastSpy.error).toHaveBeenCalled();
  });

  it('should execute full capture workflow: start -> countdown -> recording -> fetching -> inspecting', fakeAsync(() => {
    fixture.detectChanges();

    component.startSession();

    expect(studioServiceSpy.startStudioSession).toHaveBeenCalledWith('hk-device-0001', {
      label: 'walk',
      duration_sec: 5,
      pulse_count: 3,
      pulse_duration_ms: 200,
      pulse_pause_ms: 200,
      pulse_intensity: 255,
    });
    expect(component.state()).toBe('countdown');

    // Fast-forward countdown duration (3300 ms with safety margin)
    tick(3300);
    expect(component.state()).toBe('recording');

    // Fast-forward recording duration (5000 ms)
    tick(5000);

    // Fetching calls getSessionReadings and transitions to inspecting
    expect(studioServiceSpy.getSessionReadings).toHaveBeenCalledWith('hk-device-0001', 'sess-abc-12345');
    expect(component.state()).toBe('inspecting');
    expect(component.readings()).toEqual(mockImuReadings);
    expect(toastSpy.success).toHaveBeenCalledWith(jasmine.stringMatching(/Télémétrie récupérée/));
  }));

  it('should retry fetching with 800ms delay when initial response is empty', fakeAsync(() => {
    fixture.detectChanges();
    component.selectedDeviceId.set('hk-device-0001');
    component.currentSession.set(mockStudioStartResponse);

    // First call returns empty, second returns readings
    studioServiceSpy.getSessionReadings.and.returnValues(
      of({ device_id: 'hk-device-0001', session_id: 'sess-abc-12345', sample_count: 0, readings: [] }),
      of(mockStudioSessionReadingsResponse)
    );

    component.runFetching();
    expect(component.state()).toBe('fetching');
    expect(component.fetchingAttempt()).toBe(1);

    // Advance 800ms for retry
    tick(800);
    expect(studioServiceSpy.getSessionReadings).toHaveBeenCalledTimes(2);
    expect(component.fetchingAttempt()).toBe(2);
    expect(component.state()).toBe('inspecting');
    expect(component.readings()).toEqual(mockImuReadings);
  }));

  it('should validate session via confirmSession, show toast and navigate to history', () => {
    fixture.detectChanges();
    component.currentSession.set(mockStudioStartResponse);
    component.state.set('inspecting');
    component.readings.set(mockImuReadings);

    component.validateSession();

    expect(studioHistoryServiceSpy.confirmSession).toHaveBeenCalledWith('sess-abc-12345');
    expect(toastSpy.success).toHaveBeenCalledWith('Session IMU validée et enregistrée avec succès !');
    expect(component.state()).toBe('idle');
    expect(router.navigate).toHaveBeenCalledWith(['/dashboard/studio']);
  });

  it('should prompt confirmation when rejectSession is called and delete upon confirmation', () => {
    fixture.detectChanges();
    component.currentSession.set(mockStudioStartResponse);
    component.selectedDeviceId.set('hk-device-0001');
    component.state.set('inspecting');

    component.rejectSession();
    expect(component.showDeleteConfirm()).toBeTrue();

    component.confirmRejectSession();

    expect(studioHistoryServiceSpy.deleteSession).toHaveBeenCalledWith('sess-abc-12345');
    expect(toastSpy.info).toHaveBeenCalledWith('Enregistrement écarté et session supprimée.');
    expect(component.state()).toBe('idle');
    expect(component.showDeleteConfirm()).toBeFalse();
  });

  it('should allow cancelling the reject prompt without deleting', () => {
    fixture.detectChanges();
    component.currentSession.set(mockStudioStartResponse);
    component.state.set('inspecting');

    component.rejectSession();
    expect(component.showDeleteConfirm()).toBeTrue();

    component.cancelRejectPrompt();
    expect(component.showDeleteConfirm()).toBeFalse();
    expect(studioHistoryServiceSpy.deleteSession).not.toHaveBeenCalled();
    expect(component.state()).toBe('inspecting');
  });

  it('should only display delete and validate buttons in inspecting state (no cancel button)', () => {
    fixture.detectChanges();
    component.state.set('inspecting');
    component.readings.set(mockImuReadings);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const exportBtn = compiled.querySelector('#export-session-btn');
    const rejectBtn = compiled.querySelector('#reject-session-btn');
    const validateBtn = compiled.querySelector('#validate-session-btn');

    expect(exportBtn).toBeTruthy();
    expect(rejectBtn).toBeTruthy();
    expect(validateBtn).toBeTruthy();
    expect(compiled.querySelector('#device-select-btn')).toBeNull();

    // Verify action buttons in the inspecting header actions
    const inspectActions = compiled.querySelector('#inspect-actions');
    expect(inspectActions).toBeTruthy();
    const actionButtons = inspectActions!.querySelectorAll('button');
    expect(actionButtons.length).toBe(3);
    expect(actionButtons[0].id).toBe('export-session-btn');
    expect(actionButtons[1].id).toBe('reject-session-btn');
    expect(actionButtons[2].id).toBe('validate-session-btn');
  });
  it('should show error when starting session without selected device', () => {
    fixture.detectChanges();
    component.selectedDeviceId.set('');

    component.startSession();

    expect(toastSpy.error).toHaveBeenCalledWith('Veuillez sélectionner un équipement avant de lancer une session.');
    expect(studioServiceSpy.startStudioSession).not.toHaveBeenCalled();
  });

  it('should reset to idle state and clear timers when calling resetToIdle()', () => {
    fixture.detectChanges();
    component.state.set('countdown');
    component.resetToIdle();
    expect(component.state()).toBe('idle');

    component.state.set('recording');
    component.resetToIdle();
    expect(component.state()).toBe('idle');

    component.state.set('fetching');
    component.resetToIdle();
    expect(component.state()).toBe('idle');

    component.state.set('inspecting');
    component.resetToIdle();
    expect(component.state()).toBe('idle');
  });

  it('should load studio dataset statistics on init with current deviceId', () => {
    fixture.detectChanges();

    expect(studioServiceSpy.getStudioStats).toHaveBeenCalledWith('hk-device-0001');
    expect(component.datasetStats().total_sessions).toBe(80);
    expect(component.getCountForLabel('walk')).toBe(28);
    expect(component.getCountForLabel('run')).toBe(25);
    expect(component.getCountForLabel('idle')).toBe(0);
    expect(component.getCountForLabel('fall_recovery')).toBe(0);
    expect(component.targetPerClass).toBe(25);
    expect(component.classesReachingTarget()).toBe(2);
  });

  it('should render dataset summary banner and exact count chips in UI', () => {
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const summaryBanner = compiled.querySelector('#dataset-stats-summary');
    expect(summaryBanner).toBeTruthy();
    expect(summaryBanner?.textContent).toContain('80');

    // Verify exact count chip inside the card (limited to default visible activities initially)
    const exactCountChips = compiled.querySelectorAll('.label-exact-count');
    expect(exactCountChips.length).toBe(component.defaultVisibleActivitiesCount);

    // First label is 'walk' with count 28 (>= 25, green styling with exact count / 25)
    expect(exactCountChips[0].textContent).toContain('28');
    expect(exactCountChips[0].textContent).toContain('/ 25');
    expect(exactCountChips[0].classList.contains('bg-emerald-50')).toBeTrue();

    // Second label is 'idle' with count 0 (< 25, neutral styling)
    expect(exactCountChips[1].textContent).toContain('0');
    expect(exactCountChips[1].textContent).toContain('/ 25');
    expect(exactCountChips[1].classList.contains('bg-gray-50')).toBeTrue();
  });

  it('should refresh dataset stats when validating a session', () => {
    fixture.detectChanges();
    component.currentSession.set(mockStudioStartResponse);
    component.selectedDeviceId.set('hk-device-0001');
    const callCountBefore = studioServiceSpy.getStudioStats.calls.count();

    component.state.set('inspecting');
    component.validateSession();

    expect(studioHistoryServiceSpy.confirmSession).toHaveBeenCalledWith('sess-abc-12345');
    expect(studioServiceSpy.getStudioStats.calls.count()).toBe(callCountBefore + 1);
  });

  it('should refresh dataset stats when rejecting a session', () => {
    fixture.detectChanges();
    component.currentSession.set(mockStudioStartResponse);
    component.selectedDeviceId.set('hk-device-0001');
    component.state.set('inspecting');
    const callCountBefore = studioServiceSpy.getStudioStats.calls.count();

    component.confirmRejectSession();

    expect(studioHistoryServiceSpy.deleteSession).toHaveBeenCalledWith('sess-abc-12345');
    expect(studioServiceSpy.getStudioStats.calls.count()).toBe(callCountBefore + 1);
  });

  it('should reload dataset stats when selecting a different device', () => {
    fixture.detectChanges();

    component.onDeviceSelect('hk-device-0002');

    expect(studioServiceSpy.getStudioStats).toHaveBeenCalledWith('hk-device-0002');
    expect(component.selectedDeviceId()).toBe('hk-device-0002');
  });

  it('should export recording as JSON during inspection', () => {
    fixture.detectChanges();
    component.currentSession.set(mockStudioStartResponse);
    component.readings.set(mockImuReadings);
    component.state.set('inspecting');

    spyOn(URL, 'createObjectURL').and.returnValue('blob:mock');
    spyOn(URL, 'revokeObjectURL').and.stub();

    component.exportJson();

    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(toastSpy.success).toHaveBeenCalled();
  });

  it('should show info toast when trying to export with no readings', () => {
    fixture.detectChanges();
    component.currentSession.set(mockStudioStartResponse);
    component.readings.set([]);

    component.exportJson();

    expect(toastSpy.info).toHaveBeenCalled();
  });

  it('should load global dataset stats even when no device is connected or online', () => {
    deviceServiceSpy.listDevices.and.returnValue(of([])); // No devices
    studioServiceSpy.getStudioStats.calls.reset();

    fixture = TestBed.createComponent(StudioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.selectedDeviceId()).toBe('');
    expect(studioServiceSpy.getStudioStats).toHaveBeenCalledWith(undefined);
    expect(component.datasetStats().total_sessions).toBe(mockStudioDatasetStats.total_sessions);
  });

  it('should display experimental hint and badge when a custom activity is entered', () => {
    fixture.detectChanges();
    component.customLabel.set('karate_kick');
    fixture.detectChanges();

    expect(component.effectiveLabel()).toBe('karate_kick');
    expect(component.isCustomStudioLabel(component.effectiveLabel())).toBeTrue();

    const compiled = fixture.nativeElement as HTMLElement;
    const hint = compiled.querySelector('[data-testid="custom-label-experimental-hint"]');
    expect(hint).toBeTruthy();

    const badge = compiled.querySelector('[data-testid="studio-experimental-badge"]');
    expect(badge).toBeTruthy();
    expect(badge?.textContent).toContain('🧪');
  });

  it('should refresh readings on demand via refreshCurrentReadings() and update readings signal', () => {
    fixture.detectChanges();
    component.selectedDeviceId.set('hk-device-0001');
    component.currentSession.set(mockStudioStartResponse);
    component.state.set('inspecting');
    component.readings.set([]);

    studioServiceSpy.getSessionReadings.and.returnValue(of(mockStudioSessionReadingsResponse));

    component.refreshCurrentReadings();

    expect(studioServiceSpy.getSessionReadings).toHaveBeenCalledWith('hk-device-0001', 'sess-abc-12345');
    expect(component.readings()).toEqual(mockImuReadings);
    expect(toastSpy.success).toHaveBeenCalledWith(jasmine.stringMatching(/Télémétrie actualisée/));
    expect(component.isRefreshingReadings()).toBeFalse();
  });

  describe('Custom Label Card', () => {
    it('should render the custom label card in the grid with dedicated input', () => {
      fixture.detectChanges();
      const compiled = fixture.nativeElement as HTMLElement;
      const customCard = compiled.querySelector('[data-testid="studio-custom-label-card"]');
      expect(customCard).toBeTruthy();

      const input = customCard?.querySelector('input#custom-label') as HTMLInputElement;
      expect(input).toBeTruthy();
      expect(input.placeholder).toBeTruthy();
    });

    it('should focus the custom input and toggle isCustomCardActive', () => {
      fixture.detectChanges();
      const compiled = fixture.nativeElement as HTMLElement;
      const input = compiled.querySelector('input#custom-label') as HTMLInputElement;
      const focusSpy = spyOn(input, 'focus').and.callThrough();

      component.selectCustomCard();
      expect(focusSpy).toHaveBeenCalled();

      component.isCustomInputFocused.set(true);
      expect(component.isCustomCardActive()).toBeTrue();

      component.isCustomInputFocused.set(false);
      expect(component.isCustomCardActive()).toBeFalse();
    });

    it('should update custom label and clear it with clearCustomLabel', () => {
      fixture.detectChanges();
      component.onCustomLabelChange('sprint_court');
      expect(component.customLabel()).toBe('sprint_court');
      expect(component.effectiveLabel()).toBe('sprint_court');
      expect(component.isCustomCardActive()).toBeTrue();

      const event = new MouseEvent('click');
      const stopPropSpy = spyOn(event, 'stopPropagation');
      component.clearCustomLabel(event);

      expect(stopPropSpy).toHaveBeenCalled();
      expect(component.customLabel()).toBe('');
      expect(component.effectiveLabel()).toBe(component.selectedLabel());
    });

    it('should clear custom label when a predefined activity is selected', () => {
      fixture.detectChanges();
      component.customLabel.set('pivot_dance');
      expect(component.effectiveLabel()).toBe('pivot_dance');

      component.selectLabel('sit_down');
      expect(component.selectedLabel()).toBe('sit_down');
      expect(component.customLabel()).toBe('');
      expect(component.effectiveLabel()).toBe('sit_down');
    });
  });

  describe('Activity Grid Ordering & Dynamic Limit', () => {
    it('should place the custom label card first in the grid and limit visible activities by default', () => {
      fixture.detectChanges();
      const compiled = fixture.nativeElement as HTMLElement;
      const grid = compiled.querySelector('[data-testid="studio-activity-grid"]');
      expect(grid).toBeTruthy();

      expect(grid?.firstElementChild?.tagName.toLowerCase()).toBe('app-studio-custom-activity-card');

      const activityCards = compiled.querySelectorAll('app-studio-activity-card');
      expect(activityCards.length).toBe(component.defaultVisibleActivitiesCount);
      expect(component.defaultVisibleActivitiesCount).toBe(9);
    });

    it('should dynamically include extra DB labels from stats.by_label and toggle all activities', () => {
      studioServiceSpy.getStudioStats.and.returnValue(
        of({
          ...mockStudioDatasetStats,
          by_label: {
            ...mockStudioDatasetStats.by_label,
            moonwalk: 4,
          },
        })
      );

      fixture.detectChanges();
      const compiled = fixture.nativeElement as HTMLElement;

      const expectedUniqueCount = new Set([
        ...component.predefinedLabels.map((l) => l.id),
        ...(mockStudioDatasetStats.edge_ai_labels ?? []),
        ...Object.keys(mockStudioDatasetStats.by_label),
        'moonwalk',
      ]).size;

      expect(component.availableActivities().length).toBe(expectedUniqueCount);
      expect(component.availableActivities().some((a) => a.id === 'moonwalk')).toBeTrue();

      const toggleBtn = compiled.querySelector(
        '[data-testid="studio-toggle-all-activities"]'
      ) as HTMLButtonElement;
      expect(toggleBtn).toBeTruthy();
      expect(toggleBtn.textContent).toContain(String(component.availableActivities().length));

      toggleBtn.click();
      fixture.detectChanges();

      expect(component.showAllActivities()).toBeTrue();
      expect(compiled.querySelectorAll('app-studio-activity-card').length).toBe(
        component.availableActivities().length
      );
      expect(compiled.textContent).toContain('moonwalk');

      toggleBtn.click();
      fixture.detectChanges();

      expect(component.showAllActivities()).toBeFalse();
      expect(compiled.querySelectorAll('app-studio-activity-card').length).toBe(
        component.defaultVisibleActivitiesCount
      );
    });
  });
});



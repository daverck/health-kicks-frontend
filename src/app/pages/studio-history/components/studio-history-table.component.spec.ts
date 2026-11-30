import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StudioHistoryTableComponent } from './studio-history-table.component';
import { StudioSessionSummary } from '../../../models/studio-history.model';

describe('StudioHistoryTableComponent', () => {
  let component: StudioHistoryTableComponent;
  let fixture: ComponentFixture<StudioHistoryTableComponent>;

  const mockSession: StudioSessionSummary = {
    id: 1,
    uuid: 'sess-uuid-1',
    session_id: 'sess-1',
    device_id: 'hk-01',
    label: 'walk',
    is_validated: true,
    is_hitl: false,
    sample_count: 50,
    duration_sec: 5.0,
    created_at: '2026-11-08T10:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule, StudioHistoryTableComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(StudioHistoryTableComponent);
    component = fixture.componentInstance;
    component.sessions = [mockSession];
    component.getLabelBadgeClass = () => 'bg-blue-50';
    component.getLabelIcon = () => '🚶';
    component.getLabelDisplayName = () => 'Marche';
    component.isEdgeAiActivity = () => true;
    component.isCustomStudioLabel = () => false;
    component.getAuthorDisplayName = () => 'Admin';
    fixture.detectChanges();
  });

  it('should render table rows and badges correctly', () => {
    expect(component).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[data-testid="badge-validated"]')).toBeTruthy();
    expect(compiled.querySelector('[data-testid="table-badge-edge-ai"]')).toBeTruthy();
  });

  it('should emit inspect when row or inspect button is clicked', () => {
    spyOn(component.inspect, 'emit');
    const inspectBtn = fixture.nativeElement.querySelector('#inspect-btn-sess-uuid-1') as HTMLElement;
    inspectBtn.click();
    expect(component.inspect.emit).toHaveBeenCalledWith(mockSession);
  });

  it('should render responsive 2xl:inline labels and aria-labels on inspect and delete action buttons', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const inspectBtn = compiled.querySelector('#inspect-btn-sess-uuid-1') as HTMLElement;
    const deleteBtn = compiled.querySelector('[data-testid="delete-row-btn-sess-uuid-1"]') as HTMLElement;

    expect(inspectBtn).toBeTruthy();
    expect(inspectBtn.getAttribute('aria-label')).toBeTruthy();
    const inspectLabel = inspectBtn.querySelector('span.hidden');
    expect(inspectLabel?.classList.contains('2xl:inline')).toBeTrue();

    expect(deleteBtn).toBeTruthy();
    expect(deleteBtn.getAttribute('aria-label')).toBeTruthy();
    const deleteLabel = deleteBtn.querySelector('span.hidden');
    expect(deleteLabel?.classList.contains('2xl:inline')).toBeTrue();
  });

  it('should render responsive 2xl:inline labels and aria-labels on Status, Mode, and Classification badges', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const statusBadge = compiled.querySelector('[data-testid="badge-validated"]') as HTMLElement;
    const modeBadge = compiled.querySelector('[data-testid="badge-standard"]') as HTMLElement;
    const classificationBadge = compiled.querySelector('[data-testid="table-badge-edge-ai"]') as HTMLElement;

    expect(statusBadge.getAttribute('aria-label')).toBeTruthy();
    expect(statusBadge.querySelector('span.hidden')?.classList.contains('2xl:inline')).toBeTrue();

    expect(modeBadge.getAttribute('aria-label')).toBeTruthy();
    expect(modeBadge.querySelector('span.hidden')?.classList.contains('2xl:inline')).toBeTrue();

    expect(classificationBadge.getAttribute('aria-label')).toBeTruthy();
    expect(classificationBadge.querySelector('span.hidden')?.classList.contains('2xl:inline')).toBeTrue();
  });
});

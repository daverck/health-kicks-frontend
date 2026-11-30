import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimpleChange } from '@angular/core';
import { Chart, ChartEvent } from 'chart.js';
import { ImuChartComponent } from './imu-chart.component';
import { mockImuReadings } from '../../../../testing/mocks/telemetry.mock';

describe('ImuChartComponent', () => {
  let component: ImuChartComponent;
  let fixture: ComponentFixture<ImuChartComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImuChartComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ImuChartComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should render empty state message when no readings are provided', () => {
    component.readings = [];
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Aucun point de télémétrie IMU disponible');
  });

  it('should render acceleration and gyroscope canvas containers when readings are provided', () => {
    component.readings = mockImuReadings;
    fixture.detectChanges();

    // Trigger ngOnChanges
    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Accélération Tri-axiale');
    expect(compiled.textContent).toContain('Vitesse Angulaire (Gyroscope)');
    expect(compiled.querySelectorAll('canvas').length).toBe(2);
  });

  it('should emit trim handle changes when dragging a marker on the chart', () => {
    component.readings = mockImuReadings;
    component.trimStartTimeSec = 0.2;
    component.trimEndTimeSec = 2;
    component.trimSelectionEnabled = true;
    fixture.detectChanges();
    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });
    fixture.detectChanges();

    const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
    const chart = Chart.getChart(canvas);
    expect(chart).toBeTruthy();
    if (!chart) return;
    Object.defineProperty(chart, 'width', { value: 600, configurable: true });
    const xScale = chart.scales['x'];
    Object.defineProperty(xScale, 'left', { value: 0, configurable: true });
    Object.defineProperty(xScale, 'right', { value: 600, configurable: true });
    vi.spyOn(xScale, 'getPixelForValue').mockImplementation((value) =>
      Number(value) === 0.2 ? 120 : 500
    );
    vi.spyOn(xScale, 'getValueForPixel').mockReturnValue(0.4);

    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 600,
      bottom: 256,
      width: 600,
      height: 256,
      x: 0,
      y: 0,
      toJSON: () => undefined,
    });
    Object.defineProperty(canvas, 'setPointerCapture', { value: () => undefined });
    const changed = vi.fn();
    const selected = vi.fn();
    component.trimHandleChanged.subscribe(changed);
    component.timeSelected.subscribe(selected);
    const dispatchPointer = (type: string, clientX: number): void => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      canvas.dispatchEvent(event);
    };
    const triggerChartClick = (clientX: number): void => {
      chart.options.onClick?.(
        {
          x: clientX,
          y: 100,
          native: new MouseEvent('click', { clientX }),
        } as ChartEvent,
        [],
        chart
      );
    };

    dispatchPointer('pointerdown', 120);
    expect(canvas.style.cursor).toBe('grabbing');
    expect(chart.options.plugins?.tooltip?.enabled).toBeFalse();
    dispatchPointer('pointermove', 240);
    dispatchPointer('pointerup', 240);
    expect(chart.options.plugins?.tooltip?.enabled).toBeTrue();
    triggerChartClick(240);

    expect(changed).toHaveBeenCalledWith(
      jasmine.objectContaining({ handle: 'start', timeSec: jasmine.any(Number) })
    );
    expect(changed.mock.calls[0][0].timeSec).toBeCloseTo(0.4, 1);
    expect(selected).not.toHaveBeenCalled();

    dispatchPointer('pointerdown', 300);
    dispatchPointer('pointermove', 400);
    dispatchPointer('pointerup', 400);
    triggerChartClick(400);
    expect(selected).not.toHaveBeenCalled();

    triggerChartClick(450);
    expect(selected).toHaveBeenCalledTimes(1);
  });

  it('should toggle individual acceleration axes and update signals', () => {
    component.readings = mockImuReadings;
    fixture.detectChanges();
    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });
    fixture.detectChanges();

    expect(component.showAx()).toBeTrue();
    expect(component.showAy()).toBeTrue();
    expect(component.showAz()).toBeTrue();
    expect(component.showMag()).toBeFalse();

    // Toggle AX
    component.toggleAccelAxis('ax');
    expect(component.showAx()).toBeFalse();

    // Toggle AY
    component.toggleAccelAxis('ay');
    expect(component.showAy()).toBeFalse();

    // Toggle AZ
    component.toggleAccelAxis('az');
    expect(component.showAz()).toBeFalse();

    // Toggle Mag (was false, should become true)
    component.toggleAccelAxis('mag');
    expect(component.showMag()).toBeTrue();

    // Re-enable AX
    component.toggleAccelAxis('ax');
    expect(component.showAx()).toBeTrue();
  });

  it('should enable and disable all acceleration axes with quick actions', () => {
    component.readings = mockImuReadings;
    fixture.detectChanges();
    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });
    fixture.detectChanges();

    // Set all to false
    component.setAllAccel(false);
    expect(component.showAx()).toBeFalse();
    expect(component.showAy()).toBeFalse();
    expect(component.showAz()).toBeFalse();
    expect(component.showMag()).toBeFalse();

    // Set all to true
    component.setAllAccel(true);
    expect(component.showAx()).toBeTrue();
    expect(component.showAy()).toBeTrue();
    expect(component.showAz()).toBeTrue();
    expect(component.showMag()).toBeTrue();
  });

  it('should toggle individual gyroscope axes and handle quick actions', () => {
    component.readings = mockImuReadings;
    fixture.detectChanges();
    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });
    fixture.detectChanges();

    expect(component.showGx()).toBeTrue();
    expect(component.showGy()).toBeTrue();
    expect(component.showGz()).toBeTrue();

    // Toggle GX, GY, GZ
    component.toggleGyroAxis('gx');
    expect(component.showGx()).toBeFalse();

    component.toggleGyroAxis('gy');
    expect(component.showGy()).toBeFalse();

    component.toggleGyroAxis('gz');
    expect(component.showGz()).toBeFalse();

    // Quick action: all
    component.setAllGyro(true);
    expect(component.showGx()).toBeTrue();
    expect(component.showGy()).toBeTrue();
    expect(component.showGz()).toBeTrue();

    // Quick action: none
    component.setAllGyro(false);
    expect(component.showGx()).toBeFalse();
    expect(component.showGy()).toBeFalse();
    expect(component.showGz()).toBeFalse();
  });

  it('should render axis toggle buttons in DOM and handle user click events', () => {
    component.readings = mockImuReadings;
    fixture.detectChanges();
    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const axBtn = compiled.querySelector('[data-testid="toggle-axis-ax"]') as HTMLButtonElement;
    const gxBtn = compiled.querySelector('[data-testid="toggle-axis-gx"]') as HTMLButtonElement;
    const accelNoneBtn = compiled.querySelector('[data-testid="accel-select-none"]') as HTMLButtonElement;

    expect(axBtn).toBeTruthy();
    expect(gxBtn).toBeTruthy();
    expect(accelNoneBtn).toBeTruthy();

    expect(axBtn.getAttribute('aria-pressed')).toBe('true');

    // Click AX button to toggle
    axBtn.click();
    fixture.detectChanges();

    expect(component.showAx()).toBeFalse();
    expect(axBtn.getAttribute('aria-pressed')).toBe('false');

    // Click quick action "Aucun"
    accelNoneBtn.click();
    fixture.detectChanges();

    expect(component.showAx()).toBeFalse();
    expect(component.showAy()).toBeFalse();
    expect(component.showAz()).toBeFalse();
    expect(component.showMag()).toBeFalse();
  });

  it('should toggle ISB biomechanical standard guide panel', () => {
    component.readings = mockImuReadings;
    fixture.detectChanges();
    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const toggleBtn = compiled.querySelector('[data-testid="toggle-isb-guide-btn"]') as HTMLButtonElement;
    expect(toggleBtn).toBeTruthy();

    // Initially closed
    expect(component.showIsbGuide()).toBeFalse();
    expect(compiled.querySelector('[data-testid="isb-guide-panel"]')).toBeNull();

    // Toggle open
    toggleBtn.click();
    fixture.detectChanges();

    expect(component.showIsbGuide()).toBeTrue();
    const panel = compiled.querySelector('[data-testid="isb-guide-panel"]');
    expect(panel).toBeTruthy();
    expect(panel?.textContent).toContain('Cavanagh');
    expect(panel?.textContent).toContain('Antéro-postérieur');
    expect(panel?.textContent).toContain('Médio-latéral');
    expect(panel?.textContent).toContain('Longitudinal / Vertical');

    // Toggle close
    toggleBtn.click();
    fixture.detectChanges();
    expect(component.showIsbGuide()).toBeFalse();
    expect(compiled.querySelector('[data-testid="isb-guide-panel"]')).toBeNull();
  });

  it('should properly clean up Chart instances on ngOnDestroy', () => {
    component.readings = mockImuReadings;
    fixture.detectChanges();

    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });

    // Destroy should execute without throwing errors
    expect(() => component.ngOnDestroy()).not.toThrow();
  });

  it('should hide playback cursor initially until a chart click selects a timestamp', () => {
    component.readings = mockImuReadings;
    component.playbackTimeSec = 0.5;
    fixture.detectChanges();
    component.ngOnChanges({
      readings: new SimpleChange(null, mockImuReadings, true),
    });

    const chart = (component as unknown as { chartAccel: any }).chartAccel;
    const xScale = chart.scales['x'];
    xScale.left = 0;
    xScale.right = 400;
    xScale.getValueForPixel = vi.fn(() => 0.4);

    // Initially hidden before first click
    expect((component as unknown as { hasClickedPlayback: boolean }).hasClickedPlayback).toBeFalse();

    // Simulate click on chart
    const emitSpy = vi.spyOn(component.timeSelected, 'emit');
    chart.options.onClick({ native: { clientX: 100 } }, [], chart);

    expect((component as unknown as { hasClickedPlayback: boolean }).hasClickedPlayback).toBeTrue();
    expect(emitSpy).toHaveBeenCalledWith(0.4);

    // Reset when readings change (e.g. switching sessions)
    component.ngOnChanges({
      readings: new SimpleChange(mockImuReadings, [...mockImuReadings], false),
    });
    expect((component as unknown as { hasClickedPlayback: boolean }).hasClickedPlayback).toBeFalse();
  });
});

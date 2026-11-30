import { describe, it, expect, vi } from 'vitest';
import { Chart } from 'chart.js';
import {
  extractImuSeriesData,
  createPlaybackCursorPlugin,
  createAccelChartConfig,
  createGyroChartConfig,
  ImuCursorPluginState,
} from './imu-chart-config.factory';
import { ImuReading } from '../../../models/telemetry.models';

describe('ImuChartConfigFactory', () => {
  const mockReadings: ImuReading[] = [
    {
      timestamp_epoch_us: 1_000_000_000_000,
      ax: 1.0,
      ay: 2.0,
      az: 2.0, // mag = sqrt(1 + 4 + 4) = 3
      gx: 0.1,
      gy: -0.2,
      gz: 0.5,
    },
    {
      timestamp_epoch_us: 1_000_000_500_000, // 0.5s later
      ax: 0.0,
      ay: 0.0,
      az: 0.0,
      gx: 1.0,
      gy: 1.0,
      gz: 1.0,
    },
  ];

  describe('extractImuSeriesData', () => {
    it('should return empty arrays when given empty readings', () => {
      const result = extractImuSeriesData([]);
      expect(result.dataAx).toEqual([]);
      expect(result.dataAy).toEqual([]);
      expect(result.dataAz).toEqual([]);
      expect(result.dataMag).toEqual([]);
      expect(result.dataGx).toEqual([]);
      expect(result.dataGy).toEqual([]);
      expect(result.dataGz).toEqual([]);
    });

    it('should compute time offsets and magnitude accurately', () => {
      const result = extractImuSeriesData(mockReadings);

      expect(result.dataAx.length).toBe(2);
      expect(result.dataAx[0]).toEqual({ x: 0, y: 1.0 });
      expect(result.dataAx[1]).toEqual({ x: 0.5, y: 0.0 });

      // First point magnitude = sqrt(1^2 + 2^2 + 2^2) = 3.0
      expect(result.dataMag[0].y).toBeCloseTo(3.0);
      expect(result.dataMag[1].y).toBeCloseTo(0.0);

      // Gyro values
      expect(result.dataGx[0]).toEqual({ x: 0, y: 0.1 });
      expect(result.dataGy[0]).toEqual({ x: 0, y: -0.2 });
      expect(result.dataGz[0]).toEqual({ x: 0, y: 0.5 });
    });
  });

  describe('createPlaybackCursorPlugin', () => {
    it('should create plugin with id playbackCursor', () => {
      const state: ImuCursorPluginState = {
        trimSelectionEnabled: false,
        trimStartTimeSec: null,
        trimEndTimeSec: null,
        playbackTimeSec: null,
      };
      const plugin = createPlaybackCursorPlugin(() => state);
      expect(plugin.id).toBe('playbackCursor');
      expect(typeof plugin.afterDraw).toBe('function');
    });

    it('should safely exit afterDraw when scales are missing', () => {
      const plugin = createPlaybackCursorPlugin(() => ({
        trimSelectionEnabled: false,
        trimStartTimeSec: null,
        trimEndTimeSec: null,
        playbackTimeSec: null,
      }));

      const mockChart = {
        scales: {},
        ctx: {} as CanvasRenderingContext2D,
      } as unknown as Chart;

      expect(() => (plugin.afterDraw as any)(mockChart)).not.toThrow();
    });

    it('should draw shaded trim regions and markers when trim is enabled', () => {
      const state: ImuCursorPluginState = {
        trimSelectionEnabled: true,
        trimStartTimeSec: 1.0,
        trimEndTimeSec: 3.0,
        playbackTimeSec: 2.0,
      };
      const plugin = createPlaybackCursorPlugin(() => state);

      const fillRectSpy = vi.fn();
      const strokeSpy = vi.fn();
      const arcSpy = vi.fn();
      const fillTextSpy = vi.fn();

      const mockCtx = {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: strokeSpy,
        fill: vi.fn(),
        arc: arcSpy,
        fillRect: fillRectSpy,
        fillText: fillTextSpy,
        setLineDash: vi.fn(),
      } as unknown as CanvasRenderingContext2D;

      const mockChart = {
        scales: {
          x: {
            left: 0,
            right: 500,
            getPixelForValue: vi.fn((val: number) => val * 100),
          },
          y: {
            top: 20,
            bottom: 200,
          },
        },
        ctx: mockCtx,
      } as unknown as Chart;

      (plugin.afterDraw as any)(mockChart);

      // Shaded rectangles drawn for trim
      expect(fillRectSpy).toHaveBeenCalledTimes(2);
      // No language-specific letters rendered inside handles
      expect(fillTextSpy).not.toHaveBeenCalled();
      // Top and bottom outer circles drawn for start (x=100) and end (x=300)
      expect(arcSpy).toHaveBeenCalledWith(100, 14.5, 5.5, 0, 2 * Math.PI);
      expect(arcSpy).toHaveBeenCalledWith(100, 205.5, 5.5, 0, 2 * Math.PI);
      expect(arcSpy).toHaveBeenCalledWith(300, 14.5, 5.5, 0, 2 * Math.PI);
      expect(arcSpy).toHaveBeenCalledWith(300, 205.5, 5.5, 0, 2 * Math.PI);
    });

    it('should clamp right trim handle to xScale.right when duration_sec slightly exceeds last sample offset', () => {
      const arcSpy = vi.fn();
      const mockCtx = {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        setLineDash: vi.fn(),
        stroke: vi.fn(),
        arc: arcSpy,
        fill: vi.fn(),
        fillRect: vi.fn(),
      } as unknown as CanvasRenderingContext2D;

      const plugin = createPlaybackCursorPlugin(() => ({
        trimSelectionEnabled: true,
        trimStartTimeSec: 0,
        trimEndTimeSec: 12.0,
        playbackTimeSec: 12.0,
      }));

      const mockChart = {
        scales: {
          x: {
            left: 0,
            right: 500,
            getPixelForValue: vi.fn((val: number) => (val / 11.95) * 500),
          },
          y: {
            top: 20,
            bottom: 200,
          },
        },
        ctx: mockCtx,
      } as unknown as Chart;

      (plugin.afterDraw as any)(mockChart);

      expect(arcSpy).toHaveBeenCalledWith(0, 14.5, 5.5, 0, 2 * Math.PI);
      expect(arcSpy).toHaveBeenCalledWith(0, 205.5, 5.5, 0, 2 * Math.PI);
      expect(arcSpy).toHaveBeenCalledWith(500, 14.5, 5.5, 0, 2 * Math.PI);
      expect(arcSpy).toHaveBeenCalledWith(500, 205.5, 5.5, 0, 2 * Math.PI);
    });

    it('should draw symmetrical top and bottom playback circles and hide playback cursor while dragging trim', () => {
      const arcSpy = vi.fn();
      const mockCtx = {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        setLineDash: vi.fn(),
        stroke: vi.fn(),
        arc: arcSpy,
        fill: vi.fn(),
        fillRect: vi.fn(),
      } as unknown as CanvasRenderingContext2D;

      let isDraggingTrim = false;
      const plugin = createPlaybackCursorPlugin(() => ({
        trimSelectionEnabled: true,
        trimStartTimeSec: 0,
        trimEndTimeSec: 4.0,
        playbackTimeSec: 2.0,
        isDraggingTrim,
      }));

      const mockChart = {
        scales: {
          x: {
            left: 0,
            right: 500,
            getPixelForValue: vi.fn((val: number) => val * 100),
          },
          y: {
            top: 20,
            bottom: 200,
          },
        },
        ctx: mockCtx,
      } as unknown as Chart;

      (plugin.afterDraw as any)(mockChart);
      expect(arcSpy).toHaveBeenCalledWith(200, 16, 4, 0, 2 * Math.PI);
      expect(arcSpy).toHaveBeenCalledWith(200, 204, 4, 0, 2 * Math.PI);

      arcSpy.mockClear();
      isDraggingTrim = true;
      (plugin.afterDraw as any)(mockChart);
      expect(arcSpy).not.toHaveBeenCalledWith(200, 16, 4, 0, 2 * Math.PI);
      expect(arcSpy).not.toHaveBeenCalledWith(200, 204, 4, 0, 2 * Math.PI);
    });
  });

  describe('createAccelChartConfig', () => {
    it('should build configuration with 4 acceleration datasets and correct labels/colors', () => {
      const series = extractImuSeriesData(mockReadings);
      const cursorPlugin = createPlaybackCursorPlugin(() => ({
        trimSelectionEnabled: false,
        trimStartTimeSec: null,
        trimEndTimeSec: null,
        playbackTimeSec: null,
      }));

      const config = createAccelChartConfig(
        series,
        { showAx: true, showAy: false, showAz: true, showMag: false },
        cursorPlugin,
        {}
      );

      expect(config.type).toBe('line');
      expect(config.data.datasets.length).toBe(4);

      const [ax, ay, az, mag] = config.data.datasets;
      expect(ax.label).toBe('AX (g)');
      expect(ax.hidden).toBe(false);
      expect(ay.label).toBe('AY (g)');
      expect(ay.hidden).toBe(true);
      expect(az.label).toBe('AZ (g)');
      expect(az.hidden).toBe(false);
      expect(mag.label).toBe('Magnitude (g)');
      expect(mag.hidden).toBe(true);

      expect((config.options?.scales as any)?.y?.title?.text).toBe('Acceleration (g)');
      expect((config.options?.scales as any)?.x?.bounds).toBe('data');
      expect((config.options?.plugins as any)?.legend?.display).toBe(false);
      expect((config.options?.layout as any)?.padding?.right).toBeGreaterThanOrEqual(12);
      expect((config.options?.layout as any)?.padding?.left).toBeGreaterThanOrEqual(10);
    });
  });

  describe('createGyroChartConfig', () => {
    it('should build configuration with 3 gyroscope datasets and correct labels/colors', () => {
      const series = extractImuSeriesData(mockReadings);
      const cursorPlugin = createPlaybackCursorPlugin(() => ({
        trimSelectionEnabled: false,
        trimStartTimeSec: null,
        trimEndTimeSec: null,
        playbackTimeSec: null,
      }));

      const config = createGyroChartConfig(
        series,
        { showGx: true, showGy: true, showGz: false },
        cursorPlugin,
        {}
      );

      expect(config.type).toBe('line');
      expect(config.data.datasets.length).toBe(3);

      const [gx, gy, gz] = config.data.datasets;
      expect(gx.label).toBe('GX (rad/s)');
      expect(gx.hidden).toBe(false);
      expect(gy.label).toBe('GY (rad/s)');
      expect(gy.hidden).toBe(false);
      expect(gz.label).toBe('GZ (rad/s)');
      expect(gz.hidden).toBe(true);

      expect((config.options?.scales as any)?.y?.title?.text).toBe('Angular velocity (rad/s)');
      expect((config.options?.plugins as any)?.legend?.display).toBe(false);
    });
  });

  describe('commonOptions callbacks', () => {
    it('should trigger onTimeSelected when clicked if not suppressed', () => {
      const series = extractImuSeriesData(mockReadings);
      const cursorPlugin = createPlaybackCursorPlugin(() => ({
        trimSelectionEnabled: false,
        trimStartTimeSec: null,
        trimEndTimeSec: null,
        playbackTimeSec: null,
      }));
      const onTimeSelected = vi.fn();

      const config = createAccelChartConfig(
        series,
        { showAx: true, showAy: true, showAz: true, showMag: true },
        cursorPlugin,
        { onTimeSelected, shouldSuppressClick: () => false }
      );

      const mockChart = {
        scales: {
          x: {
            getValueForPixel: vi.fn((_pixel: number) => 1.25),
          },
        },
        canvas: {
          getBoundingClientRect: vi.fn(() => ({ left: 50 })),
        },
      } as unknown as Chart;

      const clickFn = config.options?.onClick as any;
      expect(typeof clickFn).toBe('function');

      clickFn({ native: { clientX: 100 } }, [], mockChart);
      expect(onTimeSelected).toHaveBeenCalledWith(1.25);
    });

    it('should not trigger onTimeSelected when suppressed', () => {
      const series = extractImuSeriesData(mockReadings);
      const cursorPlugin = createPlaybackCursorPlugin(() => ({
        trimSelectionEnabled: false,
        trimStartTimeSec: null,
        trimEndTimeSec: null,
        playbackTimeSec: null,
      }));
      const onTimeSelected = vi.fn();

      const config = createAccelChartConfig(
        series,
        { showAx: true, showAy: true, showAz: true, showMag: true },
        cursorPlugin,
        { onTimeSelected, shouldSuppressClick: () => true }
      );

      const clickFn = config.options?.onClick as any;
      clickFn({ native: { clientX: 100 } }, [], {} as Chart);
      expect(onTimeSelected).not.toHaveBeenCalled();
    });

    it('should apply custom translated axis labels when provided', () => {
      const series = extractImuSeriesData(mockReadings);
      const cursorPlugin = createPlaybackCursorPlugin(() => ({
        trimSelectionEnabled: false,
        trimStartTimeSec: null,
        trimEndTimeSec: null,
        playbackTimeSec: null,
      }));

      const config = createAccelChartConfig(
        series,
        { showAx: true, showAy: true, showAz: true, showMag: true },
        cursorPlugin,
        {},
        { xAxisTitle: 'Temps écoulé (s)', yAccelTitle: 'Accélération (g)' }
      );

      expect((config.options?.scales as any)?.x?.title?.text).toBe('Temps écoulé (s)');
      expect((config.options?.scales as any)?.y?.title?.text).toBe('Accélération (g)');
    });
  });
});

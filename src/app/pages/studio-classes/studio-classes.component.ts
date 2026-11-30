import {
  Component,
  OnInit,
  inject,
  effect,
  ElementRef,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Legend,
  Tooltip,
} from 'chart.js';
import {
  StudioClassSummaryItem,
  StudioClassDailyCount,
} from '../../models/telemetry.models';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';
import { StudioClassesKpiCardsComponent } from './components/studio-classes-kpi-cards.component';
import { StudioClassesTableComponent } from './components/studio-classes-table.component';
import { StudioClassesConfusionMatrixComponent } from './components/studio-classes-confusion-matrix.component';
import { StudioClassesSelectedCardComponent } from './components/studio-classes-selected-card.component';
import { StudioClassesStore, StudioChartMetric } from './studio-classes.store';
import { formatMonthYearFromYm } from '../../shared/formatters/date.formatters';
import { formatPercentScore } from '../../shared/formatters/number.formatters';
import {
  formatClassLabel,
  createDistributionChartConfig,
  createTimelineChartConfig,
  getConfusionMatrixCellBgClass,
} from './studio-classes-chart.factory';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Legend,
  Tooltip
);

export type { StudioChartMetric };

@Component({
  selector: 'app-studio-classes',
  standalone: true,
  imports: [
    CommonModule,
    TranslatePipe,
    StudioClassesKpiCardsComponent,
    StudioClassesTableComponent,
    StudioClassesConfusionMatrixComponent,
    StudioClassesSelectedCardComponent,
  ],
  providers: [StudioClassesStore],
  templateUrl: './studio-classes.component.html',
})
export class StudioClassesComponent implements OnInit {
  private readonly store = inject(StudioClassesStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly chartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('chartCanvas');
  readonly timelineCanvas = viewChild<ElementRef<HTMLCanvasElement>>('timelineCanvas');
  private chartInstance: Chart | null = null;
  private timelineInstance: Chart | null = null;

  // Delegated signals and state from StudioClassesStore
  readonly isLoading = this.store.isLoading;
  readonly error = this.store.error;
  readonly summary = this.store.summary;

  readonly selectedClass = this.store.selectedClass;
  readonly selectedClassStats = this.store.selectedClassStats;
  readonly isLoadingClassStats = this.store.isLoadingClassStats;

  readonly chartMetric = this.store.chartMetric;

  readonly isChartExpanded = this.store.isChartExpanded;
  readonly isTableExpanded = this.store.isTableExpanded;
  readonly isMatrixExpanded = this.store.isMatrixExpanded;
  readonly isFeaturesExpanded = this.store.isFeaturesExpanded;

  readonly hoveredCell = this.store.hoveredCell;

  readonly isTimelineExpanded = this.store.isTimelineExpanded;

  readonly timelineMode = this.store.timelineMode;
  readonly selectedMonth = this.store.selectedMonth;

  readonly classes = this.store.classes;
  readonly confusionMatrix = this.store.confusionMatrix;
  readonly sortedClasses = this.store.sortedClasses;
  readonly selectedClassSummary = this.store.selectedClassSummary;
  readonly activeDailyCounts = this.store.activeDailyCounts;
  readonly availableMonths = this.store.availableMonths;
  readonly filteredDailyCounts = this.store.filteredDailyCounts;
  readonly currentMonthIndex = this.store.currentMonthIndex;
  readonly hasPreviousMonth = this.store.hasPreviousMonth;
  readonly hasNextMonth = this.store.hasNextMonth;

  constructor() {
    // Render distribution chart when summary is loaded and canvas is ready
    effect(() => {
      const summaryData = this.summary();
      const canvasRef = this.chartCanvas();
      const selected = this.selectedClass();
      const metric = this.chartMetric();
      if (summaryData && canvasRef?.nativeElement) {
        this.renderDistributionChart(summaryData.classes, canvasRef.nativeElement, selected, metric);
      }
    });

    // Render timeline chart when filteredDailyCounts or timelineCanvas changes
    effect(() => {
      const daily = this.filteredDailyCounts();
      const canvasRef = this.timelineCanvas();
      const expanded = this.isTimelineExpanded();
      if (expanded && canvasRef?.nativeElement) {
        this.renderTimelineChart(daily, canvasRef.nativeElement);
      }
    });
  }

  ngOnInit(): void {
    // Listen to query parameters (?class=...)
    this.route.queryParamMap.subscribe((params) => {
      const classParam = params.get('class');
      this.store.setSelectedClass(classParam);
    });

    this.store.loadSummary();
  }

  loadSummary(): void {
    this.store.loadSummary();
  }

  loadClassStats(label: string): void {
    this.store.loadClassStats(label);
  }

  setChartMetric(metric: StudioChartMetric): void {
    this.store.setChartMetric(metric);
    this.triggerDistributionChartRedraw();
  }

  toggleChartExpansion(): void {
    this.store.toggleChartExpansion();
    this.triggerDistributionChartRedraw();
  }

  private triggerDistributionChartRedraw(): void {
    if (this.isChartExpanded()) {
      setTimeout(() => {
        const summaryData = this.summary();
        const canvasRef = this.chartCanvas();
        const selected = this.selectedClass();
        const metric = this.chartMetric();
        if (summaryData && canvasRef?.nativeElement) {
          this.renderDistributionChart(summaryData.classes, canvasRef.nativeElement, selected, metric);
        }
      }, 0);
    }
  }

  toggleTableExpansion(): void {
    this.store.toggleTableExpansion();
  }

  toggleMatrixExpansion(): void {
    this.store.toggleMatrixExpansion();
  }

  toggleFeaturesExpansion(): void {
    this.store.toggleFeaturesExpansion();
  }

  setHoveredCell(trueLabel: string, predLabel: string, value: number): void {
    this.store.setHoveredCell(trueLabel, predLabel, value);
  }

  clearHoveredCell(): void {
    this.store.clearHoveredCell();
  }

  readonly getMatrixCellBgClass = getConfusionMatrixCellBgClass;

  toggleTimelineExpansion(): void {
    this.store.toggleTimelineExpansion();
    if (this.isTimelineExpanded()) {
      setTimeout(() => {
        const daily = this.filteredDailyCounts();
        const canvasRef = this.timelineCanvas();
        if (canvasRef?.nativeElement) {
          this.renderTimelineChart(daily, canvasRef.nativeElement);
        }
      }, 0);
    }
  }

  selectClass(label: string | null): void {
    if (this.selectedClass() === label) {
      // Toggle off if already selected
      label = null;
    }

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: label ? { class: label } : {},
      replaceUrl: false,
    });
  }

  setTimelineMode(mode: 'all' | 'month'): void {
    this.store.setTimelineMode(mode);
  }

  selectMonth(month: string): void {
    this.store.selectMonth(month);
  }

  goToPreviousMonth(): void {
    this.store.goToPreviousMonth();
  }

  goToNextMonth(): void {
    this.store.goToNextMonth();
  }

  formatLabel(lbl: string): string {
    return formatClassLabel(lbl);
  }

  formatMonth(monthStr: string): string {
    return formatMonthYearFromYm(monthStr);
  }

  formatScore(val: number | null | undefined): string {
    return formatPercentScore(val);
  }

  private renderDistributionChart(
    classes: StudioClassSummaryItem[],
    canvas: HTMLCanvasElement,
    selectedClass: string | null,
    metric: StudioChartMetric
  ): void {
    if (this.chartInstance) {
      this.chartInstance.destroy();
      this.chartInstance = null;
    }

    const config = createDistributionChartConfig({
      classes,
      selectedClass,
      metric,
      onSelectClass: (label) => this.selectClass(label),
    });

    this.chartInstance = new Chart(canvas, config);
  }

  private renderTimelineChart(dailyCounts: StudioClassDailyCount[], canvas: HTMLCanvasElement): void {
    if (this.timelineInstance) {
      this.timelineInstance.destroy();
      this.timelineInstance = null;
    }

    const config = createTimelineChartConfig(dailyCounts);
    this.timelineInstance = new Chart(canvas, config);
  }
}

import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  ViewChild,
  effect,
  inject,
} from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { ThemeService } from '../../../../core/ui/theme.service';

Chart.register(...registerables);
Chart.defaults.font.family = "'Manrope Variable', system-ui, sans-serif";
Chart.defaults.plugins.tooltip.padding = 10;
Chart.defaults.plugins.tooltip.cornerRadius = 10;
Chart.defaults.plugins.tooltip.titleFont = { weight: 'bold', size: 12 };
Chart.defaults.plugins.tooltip.bodyFont = { weight: 'bold', size: 12 };
Chart.defaults.plugins.tooltip.boxPadding = 4;

/** Light-mode colours used by the chart builders → their dark-mode versions. */
const DARK_SWAP: Record<string, string> = {
  '#1b4a7a': '#6fa6dc',
  '#5b6b7b': '#a5b4c4',
  '#5b8fb9': '#8fbbe0',
  '#2f9e68': '#4cc38a',
  '#c4483a': '#f07a6c',
  '#7a5ea8': '#b39ae0',
  '#8794a3': '#75879a',
  'rgba(120, 140, 160, 0.14)': 'rgba(160, 180, 200, 0.10)',
  'rgba(27, 74, 122, 0.12)': 'rgba(111, 166, 220, 0.16)',
};

function swapColors<T>(value: T, dark: boolean): T {
  if (!dark) return value;
  if (typeof value === 'string') return (DARK_SWAP[value] ?? value) as T;
  if (Array.isArray(value)) return value.map((v) => swapColors(v, dark)) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = k === 'data' && Array.isArray(v) ? v : swapColors(v, dark);
    return out as T;
  }
  return value;
}

/**
 * Thin reusable wrapper around a Chart.js canvas. Panels pass a full
 * {@link ChartConfiguration}; the chart is (re)built whenever it changes or
 * the light/dark theme switches, and disposed on destroy.
 */
@Component({
  selector: 'app-chart',
  template: '<canvas #canvas></canvas>',
  styles: [
    ':host { display: block; position: relative; width: 100%; height: 100%; animation: sv-fade-in .4s ease both; }',
    'canvas { max-width: 100%; }',
  ],
})
export class ChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  @Input({ required: true }) config!: ChartConfiguration<any>;

  private readonly theme = inject(ThemeService);
  private chart?: Chart;
  private ready = false;

  constructor() {
    effect(() => {
      this.theme.isDark();
      if (this.ready) this.render();
    });
  }

  ngAfterViewInit(): void {
    this.ready = true;
    this.render();
  }

  ngOnChanges(): void {
    if (this.ready) {
      this.render();
    }
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  private render(): void {
    if (!this.config) {
      return;
    }
    const dark = this.theme.isDark();
    Chart.defaults.color = dark ? '#a5b4c4' : '#5b6b7b';
    Chart.defaults.plugins.tooltip.backgroundColor = dark ? '#2b3f57' : '#14304f';
    this.chart?.destroy();
    this.chart = new Chart(this.canvasRef.nativeElement, swapColors(this.config, dark));
  }
}

import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import {
  createChart,
  IChartApi,
  LineStyle,
  SeriesMarker,
  Time,
  UTCTimestamp,
} from 'lightweight-charts';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TRADING_URL } from '../../../environments/environment';
import { HistoryData } from '../../../shared/interface/response.interface';
import { ISignal } from '../../../shared/interface/signals.interface';

// Candles around the signal, with its levels drawn as horizontal lines.
const HISTORY_FOR: Record<string, { period: string; interval: string }> = {
  '1d': { period: '6m', interval: '1d' },
  '1h': { period: '1m', interval: '60m' },
  '15m': { period: '1w', interval: '15m' },
};

@Component({
  selector: 'app-signal-chart',
  standalone: true,
  imports: [CommonModule, ProgressSpinnerModule],
  template: `
    <div class="chart-wrap">
      <div #host class="chart-host"></div>
      @if (loading) {
      <div class="chart-overlay"><p-progressSpinner styleClass="w-3rem h-3rem" strokeWidth="4" /></div>
      } @if (error) {
      <div class="chart-overlay text-sm text-red-500">{{ error }}</div>
      }
    </div>
    <div class="legend">
      <span><i class="dot" style="background:#2563eb"></i>Entry</span>
      <span><i class="dot" style="background:#dc2626"></i>Stop loss</span>
      <span><i class="dot" style="background:#16a34a"></i>Targets</span>
      @if (signal.fvg) {<span><i class="dot" style="background:#f59e0b"></i>FVG zone</span>}
    </div>
  `,
  styles: [`
    .chart-wrap { position: relative; width: 100%; height: 340px; }
    .chart-host { width: 100%; height: 100%; }
    .chart-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: #ffffffb3; }
    .legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: #475569; margin-top: 8px; }
    .dot { display: inline-block; width: 10px; height: 3px; margin-right: 4px; vertical-align: middle; }
  `],
})
export class SignalChartComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) signal!: ISignal;
  @ViewChild('host') host!: ElementRef<HTMLDivElement>;

  loading = true;
  error = '';
  private chart?: IChartApi;
  private resizeObserver?: ResizeObserver;

  constructor(private http: HttpClient) {}

  async ngAfterViewInit() {
    const s = this.signal;
    const spec = HISTORY_FOR[s.interval] || HISTORY_FOR['1d'];
    try {
      const url = `${TRADING_URL}/stocks/history?symbol=${encodeURIComponent(s.symbol)}&period=${spec.period}&interval=${spec.interval}`;
      const res = await firstValueFrom(this.http.get<HistoryData>(url));
      this.draw(res.payload || []);
    } catch {
      this.error = 'Could not load price history';
    } finally {
      this.loading = false;
    }
  }

  private draw(rows: HistoryData['payload']) {
    const s = this.signal;
    const el = this.host.nativeElement;
    this.chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: { background: { color: '#ffffff' }, textColor: '#475569', fontSize: 11 },
      grid: { vertLines: { color: '#f1f5f9' }, horzLines: { color: '#f1f5f9' } },
      rightPriceScale: { borderColor: '#e2e8f0' },
      timeScale: { borderColor: '#e2e8f0', timeVisible: s.interval !== '1d' },
    });
    const candles = this.chart.addCandlestickSeries({
      upColor: '#16a34a', downColor: '#dc2626', borderVisible: false,
      wickUpColor: '#16a34a', wickDownColor: '#dc2626',
    });
    const toTime = (iso: string) => Math.floor(new Date(iso).getTime() / 1000) as UTCTimestamp;
    candles.setData(rows.map(r => ({ time: toTime(r.Datetime), open: r.Open, high: r.High, low: r.Low, close: r.Close })));

    const line = (price: number, color: string, title: string, style = LineStyle.Solid) =>
      candles.createPriceLine({ price, color, title, lineWidth: 1, lineStyle: style, axisLabelVisible: true });
    line(s.entry, '#2563eb', 'Entry');
    line(s.stopLoss, '#dc2626', 'SL');
    s.targets.forEach((t, i) => line(t, '#16a34a', `T${i + 1}`, LineStyle.Dashed));
    if (s.fvg) {
      line(s.fvg.high, '#f59e0b', 'FVG', LineStyle.Dotted);
      line(s.fvg.low, '#f59e0b', '', LineStyle.Dotted);
    }

    // Arrow on the signal candle (nearest candle at or before it).
    const sigTime = toTime(s.candleTime);
    const candle = [...rows].reverse().find(r => toTime(r.Datetime) <= sigTime);
    if (candle) {
      const buy = s.side === 'BUY';
      const marker: SeriesMarker<Time> = {
        time: toTime(candle.Datetime),
        position: buy ? 'belowBar' : 'aboveBar',
        color: buy ? '#16a34a' : '#dc2626',
        shape: buy ? 'arrowUp' : 'arrowDown',
        text: s.side,
      };
      candles.setMarkers([marker]);
    }
    this.chart.timeScale().fitContent();

    this.resizeObserver = new ResizeObserver(() => this.chart?.applyOptions({ width: el.clientWidth }));
    this.resizeObserver.observe(el);
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
    this.chart?.remove();
  }
}

import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import { createChart, IChartApi, ISeriesApi, LineStyle, SeriesMarker, Time, UTCTimestamp } from 'lightweight-charts';
import { IIntradayDetail, IIntradayTrade } from '../../shared/interface/intraday.interface';

// lightweight-charts shows UTC; moving every candle by 5:30 makes the axis read India time.
const ist = (iso: string) => (Math.floor(new Date(iso).getTime() / 1000) + 19800) as UTCTimestamp;

// One colour per direction, for both its buy and its sell. Not the candle, level or stop colours.
const TRADE_COLOR = { CALL: '#2563eb', PUT: '#db2777' } as const;

/** 5-minute candles of the previous day and the chosen day with every line of the plan already drawn. */
@Component({
  selector: 'app-intraday-chart',
  standalone: true,
  template: `<div #host class="host" role="img" [attr.aria-label]="data.name + ' 5-minute chart with the plan lines drawn'"></div>`,
  styles: [`.host { width: 100%; height: 460px; } @media (max-width: 767px) { .host { height: 380px; } }`],
})
export class IntradayChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) data!: IIntradayDetail;
  /** The picked trade: its entry and its own stop are drawn. */
  @Input() trade: IIntradayTrade | null = null;
  @ViewChild('host') host?: ElementRef<HTMLDivElement>;

  private chart?: IChartApi;
  private resize?: ResizeObserver;
  private shown = '';

  ngAfterViewInit() {
    this.draw();
    const el = this.host!.nativeElement;
    this.resize = new ResizeObserver(() => this.chart?.resize(el.clientWidth, el.clientHeight));
    this.resize.observe(el);
  }

  ngOnChanges() {
    if (this.host) this.draw();
  }

  private draw() {
    const el = this.host!.nativeElement;
    const d = this.data;
    // A refresh of the same view keeps the user's zoom.
    const view = `${d.id}|${d.day}`;
    const keep = this.shown === view ? this.chart?.timeScale().getVisibleLogicalRange() : null;
    this.shown = view;
    this.chart?.remove();
    const chart = (this.chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: { background: { color: '#ffffff' }, textColor: '#475569', fontSize: 11 },
      grid: { vertLines: { visible: false }, horzLines: { color: '#f1f5f9' } },
      rightPriceScale: { borderColor: '#e2e8f0' },
      timeScale: { borderColor: '#e2e8f0', timeVisible: true, secondsVisible: false, rightOffset: 4 },
    }));
    const l = d.levels;
    const candles = chart.addCandlestickSeries({
      upColor: '#16a34a', downColor: '#dc2626', borderVisible: false, wickUpColor: '#16a34a', wickDownColor: '#dc2626',
      priceLineVisible: false, lastValueVisible: false,
      // Keep every drawn level on screen, not only the candles.
      autoscaleInfoProvider: (original: any) => {
        const r = original();
        if (!r?.priceRange) return r;
        const levels = [l.high, l.low, ...(this.trade ? [this.trade.stop] : [])];
        return { ...r, priceRange: { minValue: Math.min(r.priceRange.minValue, ...levels), maxValue: Math.max(r.priceRange.maxValue, ...levels) } };
      },
    });
    candles.setData(d.candles.map((c) => ({ time: ist(c.time), open: c.open, high: c.high, low: c.low, close: c.close })));

    // Volume in its own strip under the candles; a strong candle is dark.
    const volume = chart.addHistogramSeries({ priceScaleId: 'volume', priceLineVisible: false, lastValueVisible: false });
    chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.88, bottom: 0 } });
    candles.priceScale().applyOptions({ scaleMargins: { top: 0.06, bottom: 0.16 } });
    // The 09:15 candle is not judged; its bar would only flatten the others.
    volume.setData(d.candles.filter((c) => c.volumeRatio !== null).map((c) => ({ time: ist(c.time), value: c.volume, color: c.volumeRatio! >= d.rules.volume ? '#475569' : '#dbe2ea' })));

    // After a gap the bands are very wide; they must not squash the candles.
    const band = (k: 'upper' | 'lower') =>
      chart.addLineSeries({ priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, color: '#8b5cf6', lineWidth: 1, autoscaleInfoProvider: () => null })
        .setData(d.candles.filter((c) => c[k] !== null).map((c) => ({ time: ist(c.time), value: c[k]! })));
    band('upper');
    band('lower');
    chart.addLineSeries({ priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, color: '#111827', lineWidth: 2 }).setData(d.candles.map((c) => ({ time: ist(c.time), value: c.ema })));

    this.levels(candles);
    chart.timeScale().fitContent();
    if (keep) chart.timeScale().setVisibleLogicalRange(keep);
  }

  private levels(candles: ISeriesApi<'Candlestick'>) {
    const d = this.data, l = d.levels;
    const line = (price: number | null, color: string, title: string, lineStyle = LineStyle.Solid) => {
      if (price !== null) candles.createPriceLine({ price, color, title, lineWidth: 1, lineStyle, axisLabelVisible: true });
    };
    line(l.high, '#0f766e', 'Prev high');
    line(l.low, '#0f766e', 'Prev low');
    if (this.trade) {
      const name = this.trade.direction === 'CALL' ? 'Call' : 'Put';
      line(this.trade.entry, TRADE_COLOR[this.trade.direction], `${name} entry`, LineStyle.Dashed);
      line(this.trade.stop, '#dc2626', `${name} stop`);
    }

    const marks: SeriesMarker<Time>[] = d.trades.flatMap((t, i) => {
      const call = t.direction === 'CALL', color = TRADE_COLOR[t.direction], name = `${call ? 'C' : 'P'}${i + 1}`;
      const out: SeriesMarker<Time>[] = [{ time: ist(t.entryTime), position: call ? 'belowBar' : 'aboveBar', shape: call ? 'arrowUp' : 'arrowDown', color, text: `${name} buy${t.kind === 'bubble' ? ' (bubble)' : ''}` }];
      if (t.exitTime) out.push({ time: ist(t.exitTime), position: call ? 'aboveBar' : 'belowBar', shape: 'circle', color, text: `${name} sell` });
      return out;
    });
    candles.setMarkers(marks.sort((a, b) => Number(a.time) - Number(b.time)));
  }

  ngOnDestroy() {
    this.resize?.disconnect();
    this.chart?.remove();
  }
}

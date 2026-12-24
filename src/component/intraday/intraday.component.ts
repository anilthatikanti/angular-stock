import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ButtonModule } from 'primeng/button';
import { DropdownModule } from 'primeng/dropdown';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { IIntradayCard, IIntradayDetail, IIntradayTrade, IntradayIndex } from '../../shared/interface/intraday.interface';
import { IntradayService } from '../../shared/services/intraday.service';
import { SignalsService } from '../../shared/services/signals.service';
import { IntradayChartComponent } from './intraday-chart.component';

/** Learning page: three index cards; a click shows that index with the plan's lines already drawn. */
@Component({
  selector: 'app-intraday',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, DropdownModule, ProgressSpinnerModule, IntradayChartComponent],
  templateUrl: './intraday.component.html',
  styleUrl: './intraday.component.css',
})
export class IntradayComponent implements OnInit, OnDestroy {
  cards: IIntradayCard[] = [];
  cardsError = '';
  loadingCards = false;

  selected: IntradayIndex | null = null;
  detail?: IIntradayDetail;
  detailError = '';
  loadingDetail = false;
  day = '';
  dayOptions: { label: string; value: string }[] = [];
  trade: IIntradayTrade | null = null;

  now = Date.now();
  private clock?: ReturnType<typeof setInterval>;
  private request = 0;
  private timer?: ReturnType<typeof setInterval>;

  constructor(private api: IntradayService, private title: Title) {}

  ngOnInit() {
    this.title.setTitle('Intraday | Angular Stock');
    this.loadCards();
    this.clock = setInterval(() => (this.now = Date.now()), 1000);
    // New 5-minute candles only arrive in market hours; a hidden page does not ask.
    this.timer = setInterval(() => {
      if (!document.hidden && this.marketHours()) this.refresh();
    }, 60_000);
  }

  ngOnDestroy() {
    clearInterval(this.timer);
    clearInterval(this.clock);
  }

  private marketHours(): boolean {
    const t = new Date(Date.now() + 19800e3);
    const m = t.getUTCHours() * 60 + t.getUTCMinutes();
    return t.getUTCDay() % 6 !== 0 && m >= 555 && m <= 935;
  }

  refresh() {
    this.loadCards();
    if (this.selected) this.loadDetail();
  }

  async loadCards() {
    this.loadingCards = true;
    try {
      this.cards = await this.api.cards();
      this.cardsError = '';
    } catch (err) {
      this.cardsError = SignalsService.errorText(err);
    } finally {
      this.loadingCards = false;
    }
  }

  open(id: IntradayIndex) {
    if (this.selected === id) return;
    this.selected = id;
    this.detail = undefined;
    this.trade = null;
    this.loadDetail();
  }

  changeDay() {
    this.trade = null;
    this.loadDetail();
  }

  async loadDetail() {
    if (!this.selected) return;
    const mine = ++this.request; // a slow answer must not replace a newer choice
    this.loadingDetail = true;
    try {
      const d = await this.api.detail(this.selected, this.day);
      if (mine !== this.request) return;
      const picked = this.trade?.entryTime;
      this.detail = d;
      this.trade = d.trades.find((t) => t.entryTime === picked) ?? d.trades.at(-1) ?? null;
      this.dayOptions = [{ label: 'Latest', value: '' }, { label: 'Next trading day', value: 'next' }, ...d.days.map((v) => ({ label: this.dayName(v), value: v }))];
      this.detailError = '';
    } catch (err) {
      if (mine !== this.request) return;
      this.detail = undefined;
      this.detailError = SignalsService.errorText(err);
    } finally {
      if (mine === this.request) this.loadingDetail = false;
    }
  }

  dayName(day: string): string {
    if (day === 'next') return 'the next trading day';
    return new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  }

  time(iso: string | null): string {
    return iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : '–';
  }

  where(c: IIntradayCard): string {
    return { above: 'Above the previous high', below: 'Below the previous low', between: 'Between the previous high and low' }[c.position];
  }

  lastDay(c: IIntradayCard): boolean {
    return Date.parse(c.expiry.at) - this.now < 24 * 3600e3;
  }

  /** "4d 23h 10m", with seconds on the last day. */
  countdown(c: IIntradayCard): string {
    const s = Math.floor((Date.parse(c.expiry.at) - this.now) / 1000);
    if (s <= 0) return 'Expired';
    const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    return d ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s % 60}s`;
  }

  why(t: IIntradayTrade): string {
    return { target: 'Target reached', stop: 'Stop hit', '15:10': 'Closed at 15:10', open: 'Still open' }[t.why];
  }

  total(d: IIntradayDetail): number {
    return d.trades.reduce((a, t) => a + (t.points ?? 0), 0);
  }
}

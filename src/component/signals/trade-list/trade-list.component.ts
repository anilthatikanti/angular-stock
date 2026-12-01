import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { SignalsService } from '../../../shared/services/signals.service';
import { ISignal, ITradeEntry, ITradeList, TradeStatus } from '../../../shared/interface/signals.interface';

type Filter = 'open' | 'active' | 'watching' | 'rejected' | 'done';
type Severity = 'success' | 'warning' | 'danger' | 'secondary';

/** Long and short trades decided by the AI analyst, with entry, stop loss and targets. */
@Component({
  selector: 'app-trade-list',
  standalone: true,
  imports: [CommonModule, ButtonModule, TagModule],
  templateUrl: './trade-list.component.html',
  styleUrl: './trade-list.component.css',
})
export class TradeListComponent implements OnInit, OnDestroy {
  @Input() labels: Record<string, string> = {};
  @Output() showChart = new EventEmitter<ISignal>();

  readonly directions: ('LONG' | 'SHORT')[] = ['LONG', 'SHORT'];
  readonly verdicts: ('TAKE' | 'WAIT' | 'SKIP')[] = ['TAKE', 'WAIT', 'SKIP'];
  readonly filters: { id: Filter; label: string; statuses: TradeStatus[] }[] = [
    { id: 'open', label: 'Take + watch', statuses: ['active', 'watching'] },
    { id: 'active', label: 'Take', statuses: ['active'] },
    { id: 'watching', label: 'Watch', statuses: ['watching'] },
    { id: 'done', label: 'Finished', statuses: ['closed', 'expired'] },
    { id: 'rejected', label: 'Skipped', statuses: ['rejected'] },
  ];

  data?: ITradeList;
  error = '';
  filter: Filter = 'open';
  openKey = '';
  showWeak = false; // only strong setups by default, the same as the Telegram alerts
  private filterChosen = false;
  private timer?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  constructor(private api: SignalsService, private toast: MessageService) {}

  ngOnInit() {
    this.load();
  }

  ngOnDestroy() {
    this.destroyed = true;
    clearTimeout(this.timer);
  }

  async load() {
    clearTimeout(this.timer);
    try {
      this.data = await this.api.tradeList();
      this.error = '';
      // Until the user picks a filter, show the first one that has entries (never the skipped ones).
      if (!this.filterChosen) this.filter = this.filters.find((f) => f.id !== 'rejected' && this.count(f.id) > 0)?.id ?? 'open';
    } catch (err) {
      this.error = SignalsService.errorText(err);
    }
    // keep refreshing while the AI is working
    if (!this.destroyed && !this.error && this.data?.analyst?.running) {
      this.timer = setTimeout(() => this.load(), 5000);
    }
  }

  async analyse() {
    try {
      const state = await this.api.analyseList();
      if (this.data) this.data.analyst = state;
      this.timer = setTimeout(() => this.load(), 1500);
    } catch (err) {
      this.toast.add({ severity: 'error', summary: 'Could not start the AI', detail: SignalsService.errorText(err) });
    }
  }

  async setStatus(t: ITradeEntry, status: TradeStatus) {
    try {
      Object.assign(t, await this.api.updateTrade(t.key, status, 'changed in the app'));
    } catch (err) {
      this.toast.add({ severity: 'error', summary: 'Not saved', detail: SignalsService.errorText(err) });
    }
  }

  choose(f: Filter) {
    this.filterChosen = true;
    this.filter = f;
  }

  private statusesOf(f: Filter): TradeStatus[] {
    return this.filters.find((x) => x.id === f)!.statuses;
  }

  entries(direction: 'LONG' | 'SHORT'): ITradeEntry[] {
    const st = this.statusesOf(this.filter);
    return (this.data?.entries || [])
      .filter((t) => t.direction === direction && st.includes(t.status) && this.visible(t))
      .sort((a, b) => this.strength(b) - this.strength(a) || +new Date(b.candleTime) - +new Date(a.candleTime));
  }

  private visible(t: ITradeEntry): boolean {
    return this.showWeak || t.strong !== false;
  }

  /** Not strong ones in the chosen filter. */
  get weakCount(): number {
    const st = this.statusesOf(this.filter);
    return (this.data?.entries || []).filter((t) => st.includes(t.status) && t.strong === false).length;
  }

  /** Sort order only: the widest stop first, then whether the engine's checks agree. Not a chance of winning. */
  private strength(t: ITradeEntry): number {
    return (t.stopAtr ?? 0) + (t.verdict === t.ruleVerdict ? 0.01 : 0);
  }

  count(f: Filter): number {
    const st = this.statusesOf(f);
    return (this.data?.entries || []).filter((t) => st.includes(t.status) && this.visible(t)).length;
  }

  name(symbol: string): string {
    return symbol.replace(/\.(NS|BO)$/, '');
  }

  statusText(s: TradeStatus): string {
    return { active: 'TAKE', watching: 'WATCH', rejected: 'NO TRADE', closed: 'CLOSED', expired: 'EXPIRED' }[s];
  }

  /** What the status means, in plain words. */
  meaning(t: ITradeEntry): string {
    const long = t.direction === 'LONG';
    switch (t.status) {
      case 'active': return `The AI accepts this ${long ? 'buy (long)' : 'short'} setup.`;
      case 'watching': return `Not yet. The AI is waiting for a better price or confirmation on this ${long ? 'buy (long)' : 'short'} setup.`;
      case 'rejected': return `No trade. The AI turned down this ${long ? 'buy (long)' : 'short'} setup. It is not a signal to ${long ? 'sell or short' : 'buy'}.`;
      case 'closed': return 'Finished. The stop, the targets or the time limit ended it, or it was closed by hand.';
      case 'expired': return 'Over before the AI accepted it.';
    }
  }

  severity(s: TradeStatus): Severity {
    return s === 'active' ? 'success' : s === 'watching' ? 'warning' : s === 'rejected' ? 'danger' : 'secondary';
  }

  chart(t: ITradeEntry) {
    this.showChart.emit({
      symbol: t.symbol, interval: t.interval, side: t.side, strategy: t.strategy, candleTime: t.candleTime,
      entry: t.plan.entry, stopLoss: t.plan.stopLoss, targets: t.plan.targets.map((x) => x.price),
    } as ISignal);
  }
}

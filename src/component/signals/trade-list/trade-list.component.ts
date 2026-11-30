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
    { id: 'rejected', label: 'Rejected', statuses: ['rejected'] },
    { id: 'done', label: 'Finished', statuses: ['closed', 'expired'] },
  ];

  data?: ITradeList;
  error = '';
  filter: Filter = 'open';
  openKey = '';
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

  private statusesOf(f: Filter): TradeStatus[] {
    return this.filters.find((x) => x.id === f)!.statuses;
  }

  entries(direction: 'LONG' | 'SHORT'): ITradeEntry[] {
    const st = this.statusesOf(this.filter);
    return (this.data?.entries || []).filter((t) => t.direction === direction && st.includes(t.status));
  }

  count(f: Filter): number {
    const st = this.statusesOf(f);
    return (this.data?.entries || []).filter((t) => st.includes(t.status)).length;
  }

  name(symbol: string): string {
    return symbol.replace(/\.(NS|BO)$/, '');
  }

  statusText(s: TradeStatus): string {
    return { active: 'TAKE', watching: 'WATCH', rejected: 'REJECTED', closed: 'CLOSED', expired: 'EXPIRED' }[s];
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

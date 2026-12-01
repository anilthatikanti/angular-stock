import { Component, Input, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { SignalsService } from '../../../shared/services/signals.service';
import { IResultRow, IResults, IResultSummary, ResultState } from '../../../shared/interface/signals.interface';

type Filter = 'TAKE' | 'all' | ResultState;

/** Every signal's result (triggered, won, failed) and how accurate the signals are. */
@Component({
  selector: 'app-results',
  standalone: true,
  imports: [CommonModule, DecimalPipe, ButtonModule],
  templateUrl: './results.component.html',
  styleUrl: './results.component.css',
})
export class ResultsComponent implements OnInit {
  @Input() labels: Record<string, string> = {};

  data?: IResults;
  error = '';
  loading = false;
  filter: Filter = 'TAKE';
  readonly filters: { id: Filter; label: string }[] = [
    { id: 'TAKE', label: 'AI said TAKE' },
    { id: 'won', label: 'Won' },
    { id: 'failed', label: 'Failed' },
    { id: 'running', label: 'Running' },
    { id: 'waiting', label: 'Waiting' },
    { id: 'not_triggered', label: 'Not triggered' },
    { id: 'all', label: 'All' },
  ];
  readonly groupTitles = [
    { id: 'decision' as const, title: 'By AI decision' },
    { id: 'strategy' as const, title: 'By strategy' },
    { id: 'direction' as const, title: 'By direction' },
    { id: 'alert' as const, title: 'Alerts sent to your phone' },
  ];

  constructor(private api: SignalsService) {}

  ngOnInit() {
    this.load();
  }

  async load() {
    this.loading = true;
    try {
      this.data = await this.api.results();
      this.error = '';
    } catch (err) {
      this.error = SignalsService.errorText(err);
    } finally {
      this.loading = false;
    }
  }

  private matches(r: IResultRow, f: Filter): boolean {
    return f === 'all' || (f === 'TAKE' ? r.verdict === 'TAKE' : r.state === f);
  }

  count(f: Filter): number {
    return this.data?.rows.filter((r) => this.matches(r, f)).length ?? 0;
  }

  get rows(): IResultRow[] {
    return (this.data?.rows ?? []).filter((r) => this.matches(r, this.filter)).sort((a, b) => +new Date(b.candleTime) - +new Date(a.candleTime));
  }

  name(s: string) {
    return this.labels[s] || ({ BUY: 'BUY (long)', SELL: 'SELL (short)', sent: 'Sent' } as Record<string, string>)[s] || s;
  }

  short(symbol: string) {
    return symbol.replace(/\.(NS|BO)$/, '');
  }

  winText(s: IResultSummary): string {
    return s.winRate === null ? '–' : `${s.winRate}%`;
  }
}

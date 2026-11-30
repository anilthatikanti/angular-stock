import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import { ISignal } from '../../../shared/interface/signals.interface';
import { AiReviewComponent } from '../ai-review/ai-review.component';

export const STRATEGY_LABELS: Record<string, string> = {
  sweep_fvg: 'Sweep + FVG',
  breakout: 'Breakout',
  breakdown: 'Breakdown',
};

/** One signal: levels, position size, every rule with pass/fail, backtest context. */
@Component({
  selector: 'app-signal-card',
  standalone: true,
  imports: [CommonModule, DecimalPipe, TagModule, ButtonModule, TooltipModule, AiReviewComponent],
  templateUrl: './signal-card.component.html',
  styleUrl: './signal-card.component.css',
})
export class SignalCardComponent {
  @Input({ required: true }) signal!: ISignal;
  @Output() showChart = new EventEmitter<ISignal>();
  /** Validation: the parent calls the API and updates signal.aiReview. */
  @Input() reviewing = false;
  @Input() canReview = true;
  @Output() reviewRequested = new EventEmitter<{ signal: ISignal; force: boolean }>();

  showAllRules = false;
  labels = STRATEGY_LABELS;

  get name(): string {
    return this.signal.symbol.replace(/\.(NS|BO)$/, '');
  }

  /** Calendar days (India time) since the setup's candle; 0 = today. */
  get ageDays(): number {
    const day = (t: string | number) => new Date(new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })).getTime();
    return Math.round((day(Date.now()) - day(this.signal.candleTime)) / 86400000);
  }

  get sideText(): string {
    const side = this.signal.side === 'BUY' ? 'LONG (BUY)' : 'SHORT (SELL)';
    return this.ageDays > 0 ? 'PAST ' + side : side;
  }

  /** The AI's decision in plain words, or that there is none yet. */
  get decisionText(): string {
    const r = this.signal.aiReview;
    const act = this.signal.side === 'BUY' ? 'BUY (long)' : 'SELL (short)';
    if (this.reviewing) return 'The AI is deciding…';
    if (!r || r.source !== 'ai') return `Possible ${act}, found by rules. No AI decision yet.`;
    const past = this.ageDays > 0 ? ' (judged as of that day)' : '';
    if (r.verdict === 'TAKE') return `AI decision: ${act}${past}.`;
    if (r.verdict === 'WAIT') return `AI decision: WAIT, do not ${this.signal.side === 'BUY' ? 'buy' : 'short'} yet${past}.`;
    return `AI decision: NO TRADE, it turned down this ${act} setup${past}.`;
  }

  get requiredRules() {
    return this.signal.rules.filter(r => r.required);
  }

  get confirmations() {
    return this.signal.rules.filter(r => !r.required);
  }

  /** R multiple of a target: how many times the risk it pays. */
  rOf(target: number): number {
    const risk = Math.abs(this.signal.entry - this.signal.stopLoss);
    return risk ? Math.abs(target - this.signal.entry) / risk : 0;
  }

  get notifyText(): { text: string; severity: 'success' | 'warning' | 'danger' | 'secondary' } | null {
    const n = this.signal.notified;
    if (!n) return null;
    if (n.skipped) return { text: n.reason ? `Not sent: ${n.reason}` : 'Not sent', severity: 'secondary' };
    if (n.provider === 'console') return { text: 'Not sent: alerts not set up', severity: 'warning' };
    if (n.ok) return { text: `Alert sent (${n.provider})`, severity: 'success' };
    const error = n.error || n.results?.find(r => r.error)?.error;
    return { text: `Alert failed${error ? ': ' + error : ''}`, severity: 'danger' };
  }

  get backtestWeak(): boolean {
    const b = this.signal.backtest;
    return !!b && b.trades > 0 && (b.profitFactor ?? 0) < 1;
  }
}

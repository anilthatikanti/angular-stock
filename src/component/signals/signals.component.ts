import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { TabViewModule } from 'primeng/tabview';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { DropdownModule } from 'primeng/dropdown';
import { TableModule } from 'primeng/table';
import { DialogModule } from 'primeng/dialog';
import { CheckboxModule } from 'primeng/checkbox';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TooltipModule } from 'primeng/tooltip';
import { SignalsService } from '../../shared/services/signals.service';
import {
  IAiReview,
  IAiStatus,
  IBacktestResult,
  IPattern,
  IScanRow,
  IScannerStatus,
  ISignal,
  IStrategyInfo,
  SignalInterval,
  StrategyName,
} from '../../shared/interface/signals.interface';
import { SignalCardComponent, STRATEGY_LABELS } from './signal-card/signal-card.component';
import { SignalChartComponent } from './signal-chart/signal-chart.component';
import { TradeListComponent } from './trade-list/trade-list.component';
import { ResultsComponent } from './results/results.component';
import { StockPickerComponent } from './stock-picker/stock-picker.component';

type Option<T> = { label: string; value: T };

@Component({
  selector: 'app-signals',
  standalone: true,
  imports: [
    CommonModule, DecimalPipe, FormsModule,
    TabViewModule, ButtonModule, TagModule, DropdownModule,
    TableModule, DialogModule, CheckboxModule, ProgressSpinnerModule, TooltipModule,
    SignalCardComponent, SignalChartComponent, StockPickerComponent, TradeListComponent, ResultsComponent,
  ],
  templateUrl: './signals.component.html',
  styleUrl: './signals.component.css',
})
export class SignalsComponent implements OnInit, OnDestroy {
  labels = STRATEGY_LABELS;
  activeTab = 0;
  readonly scannerTab = 5; // has its own scan button

  // status / scanner
  status?: IScannerStatus;
  aiStatus?: IAiStatus;
  reviewing = new Set<string>(); // signal keys being validated
  statusError = '';
  scanning = false;
  testingAlert = false;

  // signals list
  signals: ISignal[] = [];
  loadingSignals = false;
  signalsError = '';
  filterStrategy: StrategyName | null = null;
  filterSymbol = '';
  showWeak = false; // only strong setups by default, the same as the Telegram alerts
  showSkipped = false; // setups the AI turned down stay stored (scorecard) but are hidden
  strategyOptions: Option<StrategyName | null>[] = [{ label: 'All strategies', value: null }];

  // analyze
  analyzeSymbol = '';
  analyzeInterval: SignalInterval = '1d';
  analyzeLookback = 20;
  analyzedLookback = 20; // the one the shown results came from
  analyzedInterval: SignalInterval = '1d';
  lookbackOptions: Option<number>[] = [
    { label: 'Latest candle', value: 1 },
    { label: 'Last 5 candles', value: 5 },
    { label: 'Last 20 candles', value: 20 },
    { label: 'Last 60 candles', value: 60 },
  ];
  analyzing = false;
  analyzeResult?: { symbol: string; signals: ISignal[] };
  analyzeError = '';

  // backtest
  btSymbols: string[] = ['TCS.NS', 'INFY.NS', 'RELIANCE.NS'];
  btStrategy: StrategyName = 'sweep_fvg';
  btInterval: SignalInterval = '1d';
  btYears = 5;
  btIncludeTrades = false;
  backtesting = false;
  btResults: IBacktestResult[] = [];
  btError = '';
  btStrategyOptions: Option<StrategyName>[] = [];

  // scanner watchlist
  watchlist: string[] = [];
  watchlistSaving = false;
  private savedWatchlist = '';
  onlySetups = true;
  private polling = false;

  // chart dialog
  chartSignal: ISignal | null = null;

  intervalOptions: Option<SignalInterval>[] = [
    { label: 'Daily', value: '1d' },
    { label: '1 hour', value: '1h' },
    { label: '15 min', value: '15m' },
  ];
  yearOptions: Option<number>[] = [1, 2, 3, 5, 10].map(y => ({ label: `${y} year${y > 1 ? 's' : ''}`, value: y }));

  constructor(private api: SignalsService, private toast: MessageService) {}

  readonly autoJudgeMax = 5; // older results keep the button
  private destroyed = false;

  ngOnDestroy() {
    this.destroyed = true;
  }

  ngOnInit() {
    this.loadStrategies();
    this.loadStatus();
    this.loadAiStatus();
    this.loadSignals();
    this.loadWatchlist();
  }

  // ---------- helpers ----------

  private fail(summary: string, err: unknown): string {
    const detail = SignalsService.errorText(err);
    this.toast.add({ severity: 'error', summary, detail });
    return detail;
  }

  shortName(symbol: string) {
    return symbol.replace(/\.(NS|BO)$/, '');
  }

  /** Arrow function so it can be passed to Array.map in the template. */
  /**
   * Let the AI judge the Analyze results by itself, newest first, one at a time (from seconds
   * to minutes each, depending on where the AI runs). Stops when a new analysis starts or the AI is offline.
   */
  private async autoJudge(result: { symbol: string; signals: ISignal[] }) {
    for (const s of result.signals.slice(0, this.autoJudgeMax)) {
      if (this.destroyed || this.analyzeResult !== result) return;
      if (this.isJudged(s)) continue;
      await this.reviewSignal({ signal: s, force: false }, false);
      if (!this.isJudged(s)) return; // offline or failed: the toast explains; the button stays
    }
  }

  private isSkipped(s: ISignal): boolean {
    return this.isJudged(s) && s.aiReview?.verdict === 'SKIP';
  }

  get visibleSignals(): ISignal[] {
    const list = this.signals.filter((s) => (this.showSkipped || !this.isSkipped(s)) && (this.showWeak || this.isStrong(s)));
    return list.sort((a, b) => +new Date(b.candleTime) - +new Date(a.candleTime) || this.strength(b) - this.strength(a));
  }

  /** Order within a day: TAKE before WAIT, then the widest stop, then agreement with the checks. */
  private strength(s: ISignal): number {
    const r = s.aiReview;
    if (r?.source !== 'ai') return 0;
    const verdict = r.verdict === 'TAKE' ? 20 : r.verdict === 'WAIT' ? 10 : 0;
    return verdict + Math.min(s.stopAtr ?? 0, 5) + (r.verdict === r.ruleVerdict ? 0.01 : 0);
  }

  /** Stop far enough away; the server's limit (0 = every setup counts). */
  private isStrong(s: ISignal): boolean {
    const min = this.status?.limits?.minStopAtr ?? 1.5;
    return !min || (s.stopAtr ?? 0) >= min;
  }

  /** Hidden by each button, given the other one. */
  get skippedCount(): number {
    return this.signals.filter((s) => this.isSkipped(s) && (this.showWeak || this.isStrong(s))).length;
  }

  get weakCount(): number {
    return this.signals.filter((s) => !this.isStrong(s) && (this.showSkipped || !this.isSkipped(s))).length;
  }

  private isJudged(s: ISignal): boolean {
    return s.aiReview?.source === 'ai';
  }

  /** Analyze: is any setup from today's candle(s), in India time? */
  get hasSetupToday(): boolean {
    const day = (t: string | number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return (this.analyzeResult?.signals || []).some((s) => day(s.candleTime) === day(Date.now()));
  }

  labelOf = (name: string) => this.labels[name] || name;

  // ---------- loaders ----------

  async loadStrategies() {
    try {
      const list: IStrategyInfo[] = await this.api.strategies();
      this.strategyOptions = [{ label: 'All strategies', value: null }, ...list.map(s => ({ label: this.labels[s.name] || s.name, value: s.name }))];
      this.btStrategyOptions = list.map(s => ({ label: this.labels[s.name] || s.name, value: s.name }));
    } catch {
      // the list is only used for dropdowns; fall back to the known strategies
      this.btStrategyOptions = Object.entries(this.labels).map(([value, label]) => ({ label, value: value as StrategyName }));
      this.strategyOptions = [{ label: 'All strategies', value: null }, ...this.btStrategyOptions];
    }
  }

  async loadStatus() {
    try {
      this.status = await this.api.status();
      this.statusError = '';
    } catch (err) {
      this.statusError = SignalsService.errorText(err);
    }
  }

  async loadAiStatus() {
    try {
      this.aiStatus = await this.api.aiStatus();
    } catch {
      this.aiStatus = undefined;
    }
  }

  /**
   * Validate one signal. Stored signals are reviewed by key (result saved on the server);
   * fresh Analyze results are re-analyzed with review=1 (nothing stored).
   */
  async reviewSignal(e: { signal: ISignal; force: boolean }, stored: boolean) {
    const s = e.signal;
    this.reviewing.add(s.key);
    try {
      // A slow AI answers "running" until it is done: ask again, the server continues the same review.
      const lookback = this.analyzedLookback;
      let review: IAiReview;
      do {
        if (this.destroyed) return;
        review = stored ? await this.api.review(s.key, e.force) : await this.analyzedReview(s, lookback);
      } while (review.source === 'running');
      s.aiReview = review;
      if (s.aiReview?.source === 'pending') {
        this.toast.add({ severity: 'warn', summary: 'AI could not decide yet', detail: s.aiReview.summary });
      }
      this.loadAiStatus();
    } catch (err) {
      this.fail('Validation failed', err);
    } finally {
      this.reviewing.delete(s.key);
    }
  }

  private async analyzedReview(s: ISignal, lookback: number): Promise<IAiReview> {
    const r = await this.api.analyze(s.symbol, s.interval, lookback, s.key);
    const judged = r.signals.find((x) => x.key === s.key);
    if (!judged?.aiReview) throw new Error('This setup is no longer there (the candle changed). Analyze again.');
    return judged.aiReview;
  }

  async loadSignals(quiet = false) {
    this.loadingSignals = !quiet;
    this.signalsError = '';
    try {
      this.signals = await this.api.list({
        strategy: this.filterStrategy || undefined,
        symbol: this.filterSymbol || undefined,
        limit: 1000, // skipped ones are hidden, so load enough to fill the list
      });
    } catch (err) {
      this.signalsError = SignalsService.errorText(err);
    } finally {
      this.loadingSignals = false;
    }
  }

  async loadWatchlist() {
    try {
      this.watchlist = await this.api.getWatchlist();
      this.savedWatchlist = this.watchlist.join();
    } catch {
      /* shown via the status error */
    }
  }

  // ---------- actions ----------

  async scanNow() {
    this.scanning = true;
    try {
      const r = await this.api.scan();
      if (r.skipped) {
        this.toast.add({ severity: 'info', summary: 'Scan already running', detail: r.reason });
      } else {
        const found = r.newSignals.length;
        this.toast.add({
          severity: found ? 'success' : 'info',
          summary: `Scanned ${r.symbols} stocks in ${(r.ms / 1000).toFixed(1)}s`,
          detail: found ? `${found} new signal(s)` : 'No new signals on the latest candles',
        });
        if (r.errors.length) {
          this.toast.add({ severity: 'warn', summary: `${r.errors.length} symbol(s) failed`, detail: r.errors.map(e => `${e.symbol}: ${e.error}`).join('; ') });
        }
      }
      await Promise.all([this.loadSignals(true), this.loadStatus()]);
      void this.followAnalyst();
    } catch (err) {
      this.fail('Scan failed', err);
    } finally {
      this.scanning = false;
    }
  }

  // ---------- scanner tab ----------

  get watchlistChanged(): boolean {
    return this.watchlist.join() !== this.savedWatchlist;
  }

  /** Scan exactly the stocks shown: unsaved changes are saved first. */
  async scanWatchlist() {
    if (this.watchlistChanged) {
      await this.saveWatchlist();
      if (this.watchlistChanged) return; // not saved: the toast explains
    }
    await this.scanNow();
  }

  /** Last scan, one row per stock: new setups first, then other setups, then problems. */
  get scanRows(): IScanRow[] {
    const rank = (r: IScanRow) => (r.setups.some((s) => s.isNew) ? 0 : r.setups.some((s) => s.latest) ? 1 : r.setups.length ? 2 : r.error ? 3 : 4);
    const rows = this.status?.lastScan?.results || [];
    return (this.onlySetups ? rows.filter((r) => r.setups.length || r.error) : [...rows]).sort((a, b) => rank(a) - rank(b) || a.symbol.localeCompare(b.symbol));
  }

  get setupCount(): number {
    return (this.status?.lastScan?.results || []).filter((r) => r.setups.length).length;
  }

  get hasPatterns(): boolean {
    return this.scanRows.some((r) => r.patterns?.length);
  }

  patternTip(p: IPattern): string {
    return `Closed above ₹${p.level} on ${new Date(p.candleTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}. Information only.`;
  }

  signalOf(key: string): ISignal | undefined {
    return this.signals.find((s) => s.key === key);
  }

  verdictOf(key: string): string {
    const r = this.signalOf(key)?.aiReview;
    return r?.source === 'ai' ? r.verdict : 'waiting';
  }

  openSetup(key: string) {
    const s = this.signalOf(key);
    if (s) this.openChart(s);
  }

  /** After a scan the AI judges new setups in the background: show its answers as they arrive. */
  private async followAnalyst() {
    if (this.polling) return;
    this.polling = true;
    try {
      do {
        await new Promise((r) => setTimeout(r, 4000));
        if (this.destroyed) return;
        await this.loadStatus();
        await this.loadSignals(true);
      } while (!this.destroyed && this.status?.analyst?.running);
    } finally {
      this.polling = false;
    }
  }

  async testAlert() {
    this.testingAlert = true;
    try {
      const r = await this.api.testAlert();
      this.toast.add(r.provider === 'console'
        ? { severity: 'warn', summary: 'Alerts are not set up', detail: 'Nothing was sent: the message was only written to the trading server\'s log.' }
        : r.ok
        ? { severity: 'success', summary: 'Test alert sent', detail: `Provider: ${r.provider}` }
        : { severity: 'error', summary: 'Test alert failed', detail: r.error || r.provider });
    } catch (err) {
      this.fail('Test alert failed', err);
    } finally {
      this.testingAlert = false;
    }
  }

  async analyze() {
    const symbol = this.analyzeSymbol; // picked from the stock search
    if (!symbol) return;
    this.analyzing = true;
    this.analyzeError = '';
    this.analyzeResult = undefined;
    try {
      const lookback = this.analyzeLookback;
      const r = await this.api.analyze(symbol, this.analyzeInterval, lookback);
      this.analyzedLookback = lookback;
      this.analyzedInterval = r.interval;
      this.analyzeResult = { symbol: r.symbol, signals: r.signals };
      void this.autoJudge(this.analyzeResult);
    } catch (err) {
      this.analyzeError = SignalsService.errorText(err);
    } finally {
      this.analyzing = false;
    }
  }

  async runBacktest() {
    if (!this.btSymbols.length) return;
    this.backtesting = true;
    this.btError = '';
    try {
      this.btResults = await this.api.backtest({
        symbols: this.btSymbols,
        strategy: this.btStrategy,
        interval: this.btInterval,
        days: this.btYears * 365,
        includeTrades: this.btIncludeTrades,
      });
    } catch (err) {
      this.btError = SignalsService.errorText(err);
      this.btResults = [];
    } finally {
      this.backtesting = false;
    }
  }

  /** All symbols together (win rate and R are additive across trades). */
  get btTotals() {
    const rows = this.btResults.filter(r => r.summary.trades > 0);
    const trades = rows.reduce((a, r) => a + r.summary.trades, 0);
    const wins = rows.reduce((a, r) => a + r.summary.wins, 0);
    const totalR = rows.reduce((a, r) => a + r.summary.totalR, 0);
    return {
      trades,
      winRate: trades ? (wins / trades) * 100 : null,
      totalR,
      avgR: trades ? totalR / trades : null,
      profitable: rows.filter(r => r.summary.totalR > 0).length,
      stocks: this.btResults.length,
    };
  }

  async saveWatchlist() {
    this.watchlistSaving = true;
    try {
      this.watchlist = await this.api.setWatchlist(this.watchlist);
      this.savedWatchlist = this.watchlist.join();
      this.toast.add({ severity: 'success', summary: 'Scanner watchlist saved', detail: `${this.watchlist.length} stocks` });
    } catch (err) {
      this.fail('Could not save watchlist', err);
    } finally {
      this.watchlistSaving = false;
    }
  }

  openChart(s: ISignal) {
    this.chartSignal = s;
  }
}

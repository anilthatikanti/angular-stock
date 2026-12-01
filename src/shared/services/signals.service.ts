import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TRADING_URL } from '../../environments/environment';
import {
  IAiReview,
  IAiStatus,
  IBacktestRequest,
  IBacktestResult,
  IScanReport,
  IScannerStatus,
  ISignal,
  IAnalystState,
  IResults,
  ITradeEntry,
  ITradeList,
  TradeStatus,
  IStrategyInfo,
  SignalInterval,
  StrategyName,
} from '../interface/signals.interface';

/**
 * trading-signal-server /signals/* API. The auth interceptor adds the Firebase token;
 * the server only accepts the owner's account (OWNER_EMAILS).
 */
@Injectable({ providedIn: 'root' })
export class SignalsService {
  private readonly base = `${TRADING_URL}/signals`;

  constructor(private http: HttpClient) {}

  strategies(): Promise<IStrategyInfo[]> {
    return firstValueFrom(this.http.get<IStrategyInfo[]>(`${this.base}/strategies`));
  }

  status(): Promise<IScannerStatus> {
    return firstValueFrom(this.http.get<IScannerStatus>(`${this.base}/status`));
  }

  list(filter: { symbol?: string; strategy?: StrategyName; limit?: number } = {}): Promise<ISignal[]> {
    const params: Record<string, string> = {};
    if (filter.symbol) params['symbol'] = filter.symbol;
    if (filter.strategy) params['strategy'] = filter.strategy;
    if (filter.limit) params['limit'] = String(filter.limit);
    return firstValueFrom(this.http.get<ISignal[]>(this.base, { params }));
  }

  analyze(symbol: string, interval: SignalInterval, lookback = 1, reviewKey = ''): Promise<{ symbol: string; interval: SignalInterval; signals: ISignal[] }> {
    const params: Record<string, string> = { interval, lookback: String(lookback) };
    if (reviewKey) Object.assign(params, { review: '1', key: reviewKey });
    return firstValueFrom(
      this.http.get<{ symbol: string; interval: SignalInterval; signals: ISignal[] }>(
        `${this.base}/analyze/${encodeURIComponent(symbol)}`,
        { params }
      )
    );
  }

  /** Is the local AI (Ollama) reachable with its model pulled? */
  aiStatus(): Promise<IAiStatus> {
    return firstValueFrom(this.http.get<IAiStatus>(`${this.base}/ai/status`));
  }

  /** Validate a stored signal with the AI (cached on the server unless force). */
  review(key: string, force = false): Promise<IAiReview> {
    return firstValueFrom(this.http.post<IAiReview>(`${this.base}/review`, { key, force }));
  }

  async backtest(req: IBacktestRequest): Promise<IBacktestResult[]> {
    const res = await firstValueFrom(this.http.post<IBacktestResult | IBacktestResult[]>(`${this.base}/backtest`, req));
    return Array.isArray(res) ? res : [res];
  }

  /** Long/short list kept by the AI analyst. */
  tradeList(): Promise<ITradeList> {
    return firstValueFrom(this.http.get<ITradeList>(`${this.base}/list`));
  }

  /** What happened to every signal, and how often it worked. */
  results(): Promise<IResults> {
    return firstValueFrom(this.http.get<IResults>(`${this.base}/results`));
  }

  /** Start the AI over all undecided candidates (runs in the background on the server). */
  analyseList(): Promise<IAnalystState> {
    return firstValueFrom(this.http.post<IAnalystState>(`${this.base}/list/analyse`, {}));
  }

  updateTrade(key: string, status: TradeStatus, note: string): Promise<ITradeEntry> {
    return firstValueFrom(this.http.post<ITradeEntry>(`${this.base}/list/update`, { key, status, note }));
  }

  scan(): Promise<IScanReport> {
    return firstValueFrom(this.http.post<IScanReport>(`${this.base}/scan`, {}));
  }

  getWatchlist(): Promise<string[]> {
    return firstValueFrom(this.http.get<string[]>(`${this.base}/watchlist`));
  }

  setWatchlist(symbols: string[]): Promise<string[]> {
    return firstValueFrom(this.http.put<string[]>(`${this.base}/watchlist`, { symbols }));
  }

  testAlert(): Promise<{ ok: boolean; provider: string; error?: string }> {
    return firstValueFrom(this.http.post<{ ok: boolean; provider: string; error?: string }>(`${this.base}/notify/test`, {}));
  }

  /** Human message for a failed call (server sends { error } as JSON, auth errors as text). */
  static errorText(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) return 'Trading server is not reachable';
      if (err.status === 401) return 'Please sign in again';
      if (err.status === 403) return 'This account is not allowed to use signals (OWNER_EMAILS on the server)';
      const body = err.error;
      if (body && typeof body === 'object' && 'error' in body) return String(body.error);
      if (typeof body === 'string' && body) return body;
      return `${err.status} ${err.statusText}`;
    }
    return err instanceof Error ? err.message : String(err);
  }
}

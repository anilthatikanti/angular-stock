// Shapes returned by trading-signal-server /signals/*.

export type StrategyName = 'sweep_fvg' | 'breakout' | 'breakdown';
export type Side = 'BUY' | 'SELL';
export type SignalInterval = '1d' | '1h' | '15m';

export interface IStrategyInfo {
  name: StrategyName;
  describe: string;
}

/** One rule of a strategy: why a signal fired (or what was missing). */
export interface ISignalRule {
  rule: string;
  passed: boolean;
  required: boolean;
  detail: string;
}

export interface IBacktestSummary {
  trades: number;
  openTrades: number;
  notEntered?: number; // opened past the stop or T1: plan void
  wins: number;
  losses: number;
  winRate: number | null;
  avgR: number | null;
  totalR: number;
  profitFactor: number | null;
  maxDrawdownR: number;
  t1HitRate: number | null;
  avgBarsHeld: number | null;
}

export interface IPositionSize {
  qty: number;
  capitalUsed: number;
  maxLoss: number;
  limitedBy: 'risk' | 'capital' | string;
}

export interface INotifyResult {
  ok?: boolean;
  skipped?: boolean;
  reason?: string;
  provider?: string;
  error?: string;
}

export type ReviewVerdict = 'TAKE' | 'WAIT' | 'SKIP' | 'PENDING';

/** One deterministic check computed by the server (never by the AI). */
export interface IReviewCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

/** Stop and targets computed by the engine; the AI picks one plan. */
export interface ITradePlan {
  id: string;
  label: string;
  direction: 'LONG' | 'SHORT';
  entry: number;
  stopLoss: number;
  riskPerShare: number;
  riskPct: number;
  targets: { name: string; price: number; r: number; pct: number; book: string }[];
  size: IPositionSize;
  note: string | null;
}

export type TradeStatus = 'active' | 'watching' | 'rejected' | 'closed' | 'expired';

export interface ITradeEntry {
  key: string;
  symbol: string;
  interval: SignalInterval;
  side: Side;
  direction: 'LONG' | 'SHORT';
  strategy: StrategyName;
  candleTime: string;
  status: TradeStatus;
  verdict: ReviewVerdict;
  ruleVerdict: ReviewVerdict;
  confidence: string | null;
  stopAtr?: number | null;
  strong?: boolean;
  plan: ITradePlan;
  invalidation: string;
  summary: string;
  explanation: string;
  keyRisks: string[];
  whatToWatch: string[];
  lastPrice: number | null;
  outcome: { r: number | null; entered?: boolean; entryPrice?: number | null; targetsHit: number; exitReason: string; open: boolean; bars: number } | null;
  history: { at: string; by: string; status: TradeStatus; note: string | null }[];
}

export type ResultState = 'waiting' | 'not_triggered' | 'running' | 'won' | 'failed';

export interface IResultSummary {
  name?: string;
  signals: number;
  waiting: number;
  notTriggered: number;
  running: number;
  finished: number;
  won: number;
  failed: number;
  winRate: number | null;
  winRange: [number, number] | null;
  t1Rate: number | null;
  avgR: number | null;
  totalR: number;
  breakEven: number | null;
  enough: boolean;
}

export interface IResultRow {
  key: string;
  symbol: string;
  side: Side;
  strategy: StrategyName;
  candleTime: string;
  verdict: ReviewVerdict;
  sent: boolean;
  limited?: string | null;
  planEntry: number | null;
  stopLoss: number | null;
  entryPrice: number | null;
  lastPrice: number | null;
  r: number | null;
  targetsHit: number;
  bars: number;
  exitTime: string | null;
  state: ResultState;
  text: string;
}

export interface IPaper {
  rule: { id: string; start: string; judgeAt: number; title: string; text: string };
  updatedAt: string | null;
  summary: { finished: number; running: number; won: number; winRate: number | null; avgPct: number | null; benchmarkPct: number | null; betterBy: number | null; judgeAt: number; verdict: 'collecting' | 'passed' | 'failed' };
  trades: { symbol: string; candleTime: string; open: boolean; entry: number | null; exit?: number; reason: string; pct?: number; benchmark?: number | null }[];
}

export interface IResults {
  take: IResultSummary;
  all: IResultSummary;
  groups: Record<'decision' | 'strategy' | 'direction' | 'alert', IResultSummary[]>;
  minToJudge: number;
  rows: IResultRow[];
  papers?: IPaper[];
}

export interface IAnalystState {
  running: boolean;
  total: number;
  done: number;
  current: string | null;
  problem: string | null;
}

export interface IVerdictScore {
  finished: number;
  notEntered?: number;
  stillOpen: number;
  winRate: number | null;
  avgR: number | null;
}

export interface ITradeList {
  entries: ITradeEntry[];
  scorecard: Record<'TAKE' | 'WAIT' | 'SKIP', IVerdictScore>;
  analyst: IAnalystState;
}

/** The AI's decision on a signal. Final; PENDING while the AI is offline. */
export interface IAiReview {
  source: 'ai' | 'pending' | 'running' | 'rules'; // 'running' = ask again; 'rules' = reviews stored before the AI became final
  verdict: ReviewVerdict;
  ruleVerdict: ReviewVerdict;      // what the engine's checks would say (evidence only)
  disagrees?: boolean;
  plan?: ITradePlan | null;
  confidence: 'low' | 'medium' | 'high' | null;
  summary: string;
  explanation: string | null;
  keyRisks: string[];
  whatToWatch: string[];
  checks: IReviewCheck[];
  model: string | null;
  ms?: number;
  promptVersion: string;
  createdAt: string;
}

export interface IAiStatus {
  available: boolean;
  reachable: boolean;
  url: string;
  model: string;
  models: string[];
  problem: string | null;
  reviewNewSignals: boolean;
  alertVerdicts: string[];
}

/** Chart pattern that broke out recently. A label only: not used by the rules or the AI. */
export interface IPattern {
  name: string;
  label: string;
  candleTime: string;
  level: number;
}

export interface ISignal {
  stopAtr?: number; // stop distance in ATR; 1.5 or more = strong
  patterns?: IPattern[];
  key: string;
  symbol: string;
  interval: SignalInterval;
  strategy: StrategyName;
  strategyVersion?: string;
  aiReview?: IAiReview;
  side: Side;
  candleTime: string;
  candleClosed?: boolean;
  entry: number;
  stopLoss: number;
  riskPerShare: number;
  targets: number[];
  score: number;
  maxScore: number;
  rules: ISignalRule[];
  invalidation: string;
  level?: number;
  fvg?: { low: number; high: number };
  sweep?: { date: string; level: number; extreme: number };
  size?: IPositionSize;
  backtest?: IBacktestSummary;
  notified?: INotifyResult;
  createdAt: string;
}

export interface IScanRow {
  symbol: string;
  price: number | null;
  changePct: number | null;
  candleTime: string | null;
  patterns?: IPattern[];
  setups: { key: string; strategy: StrategyName; side: Side; candleTime: string; latest: boolean; forming: boolean; isNew: boolean }[];
  error?: string;
}

export interface IScanReport {
  startedAt: string;
  symbols: number;
  newSignals: { key: string; symbol: string; strategy: StrategyName; side: Side }[];
  errors: { symbol: string; error: string }[];
  ms: number;
  results?: IScanRow[];
  skipped?: boolean;
  reason?: string;
}

export interface IScannerStatus {
  nseOpen: boolean;
  scanner: { enabled: boolean; interval: SignalInterval; everyMin: number; everyMinOpen?: number; outsideMarket?: boolean; strategies: StrategyName[] };
  alertProvider: string;
  limits?: { minStopAtr?: number; maxNewPerDay: number; maxOpen: number; open: number; today: number };
  analyst?: IAnalystState;
  morning?: { enabled: boolean; time: string; last: { date: string; at: string; ok: boolean; provider?: string; error?: string | null; newTrades?: number; session?: string } | null };
  lastScan: IScanReport | null;
}

export interface IRuleImpact {
  rule: string;
  tradesWith: number;
  winRateWith: number | null;
  tradesWithout: number;
  winRateWithout: number | null;
}

export interface IBacktestTrade {
  entryTime: string;
  exitTime: string;
  side: Side;
  entry: number;
  stopLoss: number;
  targets: number[];
  r: number;
  targetsHit: number;
  exitReason: string;
  bars: number;
  score: number;
  passedRules: string[];
  open: boolean;
}

export interface IBacktestResult {
  symbol: string;
  strategy: StrategyName;
  interval: SignalInterval;
  bars: number;
  from: string;
  to: string;
  summary: IBacktestSummary;
  ruleImpact: IRuleImpact[];
  trades?: IBacktestTrade[];
}

export interface IBacktestRequest {
  symbols: string[];
  strategy: StrategyName;
  interval: SignalInterval;
  days: number;
  includeTrades: boolean;
}

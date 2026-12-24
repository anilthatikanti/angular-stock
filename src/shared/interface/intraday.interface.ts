export type IntradayIndex = 'NIFTY' | 'BANKNIFTY' | 'SENSEX';

export interface IIntradayLevels {
  high: number;
  low: number;
  range: number;
  stopDistance: number;
}

export interface IIntradayTrade {
  direction: 'CALL' | 'PUT';
  /** bounce = band touch, EMA 9 cross and strong volume; bubble = EMA 9 cross while the bands open wide, any volume. */
  kind: 'bounce' | 'bubble';
  entryTime: string;
  entry: number;
  stop: number;
  target: number | null;
  exitTime: string | null;
  exit: number | null;
  why: 'target' | 'stop' | '15:10' | 'open';
  points: number | null;
  /** The signal candle's volume against the average before it; null when not known. */
  volume: number | null;
}

export interface IIntradayCard {
  id: IntradayIndex;
  name: string;
  error?: string;
  /** Session date, or 'next' for the day after the last session. */
  day: string;
  prevDay: string;
  lastTime: string;
  last: number;
  change: number;
  changePct: number;
  /** Last price against the previous day's high and low. */
  position: 'above' | 'between' | 'below';
  emaSide: 'above' | 'below';
  ema: number;
  upper: number | null;
  lower: number | null;
  levels: IIntradayLevels;
  /** Next option expiry of this index, 15:30 India time. */
  expiry: { at: string; kind: 'weekly' | 'monthly' };
  trades: IIntradayTrade[];
  skippedNear: number;
  skippedWeak: number;
  volumeFund: string;
}

export interface IIntradayCandle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  ema: number;
  upper: number | null;
  lower: number | null;
  volume: number;
  /** Null when the volume is not known, as for the 09:15 candle. */
  volumeRatio: number | null;
}

export interface IIntradayDetail extends IIntradayCard {
  days: string[];
  candles: IIntradayCandle[];
  rules: { volume: number; bubble: number };
}

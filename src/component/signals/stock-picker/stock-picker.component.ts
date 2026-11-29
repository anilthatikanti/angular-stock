import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { TooltipModule } from 'primeng/tooltip';
import { StockService } from '../../../shared/services/stock.service';

export interface PickedStock {
  symbol: string;
  name: string;
  price?: number;
}

/** Company names already seen, so chips can show names for symbols loaded from the server. */
const NAME_CACHE = new Map<string, string>();

/**
 * Stock search, same source and behaviour as the watchlist search:
 * empty box -> Nifty 50, typing -> any stock via /stocks/search (Yahoo), so nobody has to
 * know "TCS.NS". Two-way binds symbols: [(symbols)]="list" (multiple) or [(symbol)]="one".
 */
@Component({
  selector: 'app-stock-picker',
  standalone: true,
  imports: [CommonModule, DecimalPipe, FormsModule, AutoCompleteModule, TooltipModule],
  templateUrl: './stock-picker.component.html',
  styleUrl: './stock-picker.component.css',
})
export class StockPickerComponent implements OnChanges {
  @Input() multiple = true;
  @Input() placeholder = 'Search stock';
  @Input() symbols: string[] = [];
  @Output() symbolsChange = new EventEmitter<string[]>();
  @Input() symbol = '';
  @Output() symbolChange = new EventEmitter<string>();

  value: PickedStock[] | PickedStock | null = null;
  suggestions: PickedStock[] = [];
  searchFailed = false;
  searching = false;

  constructor(private stockService: StockService) {}

  ngOnChanges(changes: SimpleChanges) {
    if (this.multiple && changes['symbols']) {
      const current = (this.value as PickedStock[] | null)?.map((s) => s.symbol) ?? [];
      if (current.join() !== (this.symbols ?? []).join()) {
        this.value = (this.symbols ?? []).map((s) => this.toPicked(s));
      }
    }
    if (!this.multiple && changes['symbol']) {
      const current = (this.value as PickedStock | null)?.symbol ?? '';
      if (current !== this.symbol) this.value = this.symbol ? this.toPicked(this.symbol) : null;
    }
  }

  private toPicked(symbol: string): PickedStock {
    return { symbol, name: NAME_CACHE.get(symbol) || this.shortName(symbol) };
  }

  shortName(symbol: string): string {
    return symbol.replace(/\.(NS|BO)$/, '');
  }

  /** Indian listings are priced in rupees; others in their own currency. */
  isIndian(symbol: string): boolean {
    return /.(NS|BO)$/.test(symbol) || symbol.startsWith('^NSE') || symbol === '^BSESN';
  }

  /** NSE first, then BSE, then indices, then foreign listings; search order kept within each. */
  private rank(symbol: string): number {
    if (symbol.endsWith('.NS')) return 0;
    if (symbol.endsWith('.BO')) return 1;
    if (symbol.startsWith('^')) return 2;
    return 3;
  }

  exchangeOf(symbol: string): string {
    if (symbol.endsWith('.NS')) return 'NSE';
    if (symbol.endsWith('.BO')) return 'BSE';
    if (symbol.startsWith('^')) return 'Index';
    return '';
  }

  private selectedSymbols(): Set<string> {
    if (this.multiple) return new Set(((this.value as PickedStock[] | null) ?? []).map((s) => s.symbol));
    return new Set();
  }

  async search(event: AutoCompleteCompleteEvent) {
    const query = (event.query || '').trim();
    this.searchFailed = false;
    this.searching = true;
    this.suggestions = [];
    try {
      let list: PickedStock[];
      if (!query) {
        // Empty box: Nifty 50, like the watchlist.
        if (!this.stockService.nifty50Data.length) await this.stockService.loadNifty50Tokens();
        list = this.stockService.nifty50Data.map((s) => ({ symbol: s.symbol, name: s.name, price: s.current_price }));
      } else {
        const found = await this.stockService.searchStocks(query);
        list = found
          .map((s, i) => ({ s: { symbol: s.symbol, name: s.name, price: s.current_price || undefined }, i }))
          .sort((a, b) => this.rank(a.s.symbol) - this.rank(b.s.symbol) || a.i - b.i)
          .map((x) => x.s);
      }
      for (const s of list) if (s.name) NAME_CACHE.set(s.symbol, s.name);
      const taken = this.selectedSymbols();
      this.suggestions = list.filter((s) => !taken.has(s.symbol)).slice(0, 50);
    } catch {
      this.searchFailed = true;
      this.suggestions = [];
    } finally {
      this.searching = false;
    }
  }

  onChange() {
    if (this.multiple) {
      const list = ((this.value as PickedStock[] | null) ?? []).map((s) => s.symbol);
      this.symbols = [...new Set(list)];
      this.symbolsChange.emit(this.symbols);
    } else {
      const v = this.value as PickedStock | string | null;
      // Ignore free text: only a picked result counts as a stock.
      this.symbol = v && typeof v === 'object' ? v.symbol : '';
      this.symbolChange.emit(this.symbol);
    }
  }
}

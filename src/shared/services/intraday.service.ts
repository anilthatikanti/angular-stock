import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TRADING_URL } from '../../environments/environment';
import { IIntradayCard, IIntradayDetail, IntradayIndex } from '../interface/intraday.interface';

/** trading-signal-server /intraday: the intraday plan's lines for NIFTY, BANK NIFTY and SENSEX. */
@Injectable({ providedIn: 'root' })
export class IntradayService {
  private readonly base = `${TRADING_URL}/intraday`;

  constructor(private http: HttpClient) {}

  cards(): Promise<IIntradayCard[]> {
    return firstValueFrom(this.http.get<IIntradayCard[]>(this.base));
  }

  detail(id: IntradayIndex, day = ''): Promise<IIntradayDetail> {
    return firstValueFrom(this.http.get<IIntradayDetail>(`${this.base}/${id}`, { params: day ? { day } : {} }));
  }
}

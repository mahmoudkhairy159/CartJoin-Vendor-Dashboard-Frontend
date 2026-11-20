import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement, SettlementLine } from '../models/settlement.model';

export interface SettlementListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: SettlementStatus;
  currencyId?: number;
}

@Injectable({ providedIn: 'root' })
export class SettlementsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'settlements';

  list(query: SettlementListQuery = {}): Observable<Paginated<Settlement> | undefined> {
    return this.api.get<Paginated<Settlement>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        currencyId: query.currencyId,
      }),
    });
  }

  show(id: number): Observable<Settlement | undefined> {
    return this.api.get<Settlement>(`${this.resourcePath}/${id}`, {
      params: toQueryParams({ include_lines: 0 }),
    });
  }

  lines(id: number, page: number, perPage: number): Observable<Paginated<SettlementLine> | undefined> {
    return this.api.get<Paginated<SettlementLine>>(`${this.resourcePath}/${id}/lines`, {
      params: toQueryParams({page, per_page: perPage}),
    });
  }

}

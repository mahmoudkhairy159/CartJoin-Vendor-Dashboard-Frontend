import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { RefundStatus } from '@domain/enums/refund-status';
import { Refund } from '../models/refund.model';

export interface RefundListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: RefundStatus;
  dateRange?: readonly [string, string];
}

/**
 * Refunds, from `Modules/Refund/routes/vendor-api.php`.
 *
 * Pure read: no create, update or destroy route exists on this guard at all,
 * and there is no dispute mechanism to build against.
 */
@Injectable({ providedIn: 'root' })
export class RefundsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'refunds';

  list(query: RefundListQuery = {}): Observable<Paginated<Refund> | undefined> {
    return this.api.get<Paginated<Refund>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        'dateRange[0]': query.dateRange?.[0],
        'dateRange[1]': query.dateRange?.[1],
      }),
    });
  }

  show(id: number): Observable<Refund | undefined> {
    return this.api.get<Refund>(`${this.resourcePath}/${id}`);
  }
}

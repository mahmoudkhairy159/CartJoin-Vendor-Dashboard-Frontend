import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { ReturnStatus } from '@domain/enums/return-status';
import { InspectReturnPayload, OrderReturn } from '../models/return.model';

export interface ReturnWriteOptions {
  context?: HttpContext;
}

export interface ReturnListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: ReturnStatus;
  dateRange?: readonly [string, string];
  /**
   * Server-verified parent scope for related tabs
   * (`ReturnRequestFilter::orderId()`). Not surfaced in the toolbar — only
   * `RELATED_LIST_SCOPE` sets it.
   */
  orderId?: number;
}

/**
 * Returns, from `Modules/OrderReturn/routes/vendor-api.php`.
 *
 * A vendor admin cannot create or delete a return — it is opened by a
 * customer. What a vendor admin can do is look at their own slice of it and
 * record an advisory inspection verdict on their own lines; nothing on this
 * surface moves `ReturnRequest.status`, which is Tenant-Admin-only.
 */
@Injectable({ providedIn: 'root' })
export class ReturnsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'returns';

  list(query: ReturnListQuery = {}): Observable<Paginated<OrderReturn> | undefined> {
    return this.api.get<Paginated<OrderReturn>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        orderId: query.orderId,
        'dateRange[0]': query.dateRange?.[0],
        'dateRange[1]': query.dateRange?.[1],
      }),
    });
  }

  show(id: number): Observable<OrderReturn | undefined> {
    return this.api.get<OrderReturn>(`${this.resourcePath}/${id}`);
  }

  /**
   * Records an advisory verdict on the vendor's own lines. **Never changes
   * the return's own status** — the response reflects `status`/`status_label`
   * unchanged; only the inspected lines' own fields differ.
   *
   * Lines this vendor does not own are silently skipped server-side (the same
   * anti-enumeration posture as the 404 on the return itself), so a response
   * that omits one of the submitted line ids is not an error.
   */
  inspect(
    id: number,
    payload: InspectReturnPayload,
    options: ReturnWriteOptions = {},
  ): Observable<OrderReturn | undefined> {
    return this.api.post<OrderReturn>(`${this.resourcePath}/${id}/inspect`, payload, options);
  }
}

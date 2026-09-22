import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { CommissionAdjustment, OrderItemCommission } from '../models/commission.model';
import {
  CommissionAdjustmentPageQuery,
  CommissionPageQuery,
} from '../models/commission-filters.model';

/** Every commission list reads `per_page` and defaults to 15. */
export const COMMISSION_PAGE_SIZE = 15;

/**
 * Commissions and their manual adjustments, from
 * `Modules/Commission/routes/vendor-api.php`.
 *
 * Not a `CrudApiService` — this guard is read-only by construction: only
 * `commissions.index`, `commissions.show` and `commission-adjustments.index`
 * exist, no create/update/destroy anywhere in the module.
 *
 * Both list envelopes use `meta`, not `pagination` (`ApiClient.normalizeData`
 * already accounts for this shape). `commission-adjustments`'s
 * `CommissionAdjustmentCollection` has **no custom `toArray()`** on the
 * backend, so it falls through to Laravel's default paginated-resource
 * envelope (`{data, links, meta}`) rather than the sibling commission
 * collection's explicit `{data, meta}` — `ApiClient` reads `meta` either way,
 * so no special-casing was needed here.
 */
@Injectable({ providedIn: 'root' })
export class CommissionsApiService {
  private readonly api = inject(ApiClient);

  private readonly commissionsPath = 'commissions';
  private readonly adjustmentsPath = 'commission-adjustments';

  list(query: CommissionPageQuery = {}): Observable<Paginated<OrderItemCommission> | undefined> {
    return this.api.get<Paginated<OrderItemCommission>>(this.commissionsPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page ?? COMMISSION_PAGE_SIZE,
        status: query.status,
        orderId: query.orderId,
      }),
    });
  }

  show(id: number): Observable<OrderItemCommission | undefined> {
    return this.api.get<OrderItemCommission>(`${this.commissionsPath}/${id}`);
  }

  listAdjustments(
    query: CommissionAdjustmentPageQuery = {},
  ): Observable<Paginated<CommissionAdjustment> | undefined> {
    return this.api.get<Paginated<CommissionAdjustment>>(this.adjustmentsPath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page ?? COMMISSION_PAGE_SIZE,
        type: query.type,
        orderItemCommissionId: query.orderItemCommissionId,
      }),
    });
  }
}

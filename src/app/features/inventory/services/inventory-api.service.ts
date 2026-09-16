import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { InventoryAdjustmentPayload, InventoryBalance } from '@domain/models/inventory.model';
import { sortQueryParams } from '@shared/utils/list-query';
import { InventoryBalanceListQuery } from '../models/inventory-filters.model';

export interface InventoryWriteOptions {
  context?: HttpContext;
}

/** `InventoryBalanceController::index` defaults to 15 when `perPage` is absent. */
export const INVENTORY_BALANCE_PAGE_SIZE = 15;

/**
 * No sortable columns are documented on this endpoint — `InventoryBalance::filter()`
 * has no `sortBy` handling, so nothing is forwarded; kept as an explicit empty
 * list (rather than omitting `sortQueryParams` entirely) so a later confirmed
 * addition is a one-line diff.
 */
const INVENTORY_BALANCE_SORTABLE_COLUMNS: readonly string[] = [];

/**
 * `Modules/Inventory/routes/vendor-api.php` — balances (list-only) and
 * adjustments (create-only). Not a `CrudApiService` subclass: the two
 * resources share no verb set (no show/update/delete on either), so a
 * hand-written service is honester than overriding away most of the base
 * class.
 */
@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private readonly api = inject(ApiClient);

  /**
   * ⚠️ **`perPage` (camelCase), not `per_page`.** Confirmed against
   * `InventoryBalanceController::index()`:
   * `$request->input('perPage', 15)`. Every other list endpoint on this
   * dashboard reads `per_page` — this is the sole exception.
   */
  listBalances(
    query: InventoryBalanceListQuery = {},
  ): Observable<Paginated<InventoryBalance> | undefined> {
    return this.api.get<Paginated<InventoryBalance>>('inventory/balances', {
      params: toQueryParams({
        page: query.page,
        perPage: query.per_page ?? INVENTORY_BALANCE_PAGE_SIZE,
        search: query.search,
        variantId: query.variantId,
        locationId: query.locationId,
        lowStock: query.lowStock,
        ...sortQueryParams(query.sort, INVENTORY_BALANCE_SORTABLE_COLUMNS),
      }),
    });
  }

  /**
   * `POST inventory/adjustments`. 201 on success; the backend applies every
   * line to the vendor's default location and answers the created record (not
   * consumed here — the caller navigates back to the balance list and lets it
   * reload). A `variant_id` outside the vendor's own catalogue 404s rather
   * than 403s (anti-enumeration).
   */
  createAdjustment(
    payload: InventoryAdjustmentPayload,
    options: InventoryWriteOptions = {},
  ): Observable<unknown> {
    return this.api.post('inventory/adjustments', payload, options);
  }
}

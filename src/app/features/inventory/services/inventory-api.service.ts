import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  InventoryAdjustment,
  InventoryAdjustmentPayload,
  InventoryBalance,
  InventoryVariant,
} from '@domain/models/inventory.model';
import { rangeQueryParams, sortQueryParams } from '@shared/utils/list-query';
import {
  InventoryAdjustmentListQuery,
  InventoryBalanceListQuery,
  InventoryVariantListQuery,
} from '../models/inventory-filters.model';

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

  /** Catalogue lookup; unlike balances, this includes variants awaiting first stock. */
  listVariants(
    query: InventoryVariantListQuery = {},
  ): Observable<Paginated<InventoryVariant> | undefined> {
    return this.api.get<Paginated<InventoryVariant>>('inventory/variants', {
      params: toQueryParams({
        search: query.search,
        page: query.page ?? 1,
        per_page: query.per_page ?? 20,
      }),
    });
  }

  /**
   * `per_page` now, like every other list on this dashboard.
   * `InventoryBalanceController::index()` reads
   * `$request->input('per_page', $request->input('perPage', 15))`, so the old
   * camelCase spelling still works for any bookmarked URL — but nothing here
   * needs to send it any more.
   */
  listBalances(
    query: InventoryBalanceListQuery = {},
  ): Observable<Paginated<InventoryBalance> | undefined> {
    return this.api.get<Paginated<InventoryBalance>>('inventory/balances', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page ?? INVENTORY_BALANCE_PAGE_SIZE,
        search: query.search,
        variantId: query.variantId,
        locationId: query.locationId,
        productId: query.productId,
        lowStock: query.lowStock,
        ...rangeQueryParams('dateRange', query.dateRange),
        ...sortQueryParams(query.sort, INVENTORY_BALANCE_SORTABLE_COLUMNS),
      }),
    });
  }

  /**
   * `GET inventory/adjustments` — the read-back a vendor never had: before
   * this route existed it could post an adjustment and then had no way to see
   * it again.
   *
   * Items arrive constrained to this vendor's own variants, so a
   * tenant-authored adjustment spanning several vendors shows only the lines
   * that are this vendor's to see.
   */
  listAdjustments(
    query: InventoryAdjustmentListQuery = {},
  ): Observable<Paginated<InventoryAdjustment> | undefined> {
    return this.api.get<Paginated<InventoryAdjustment>>('inventory/adjustments', {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page ?? INVENTORY_BALANCE_PAGE_SIZE,
        search: query.search,
        status: query.status,
        locationId: query.locationId,
        ...rangeQueryParams('dateRange', query.dateRange),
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

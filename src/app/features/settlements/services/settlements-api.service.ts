import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement } from '../models/settlement.model';

export interface SettlementListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: SettlementStatus;
  currencyId?: number;
}

export interface ExportSettlementPayload {
  currency_id: number;
  from: string;
  to: string;
}

export interface ExportSettlementOptions {
  context?: HttpContext;
}

/**
 * Settlements, from `Modules/SettlementPayout/routes/vendor-api.php`.
 *
 * Pure read for `list`/`show`. `exportStatement` is fire-and-forget:
 * `POST /settlements/export` dispatches a background job and answers
 * `202 Accepted` with a message only — no job id, no polling, no download
 * URL. Hand-written against `ApiClient` directly (not `CrudApiService`)
 * because this isn't a create.
 */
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
    return this.api.get<Settlement>(`${this.resourcePath}/${id}`);
  }

  /**
   * Fire-and-forget. Resolves once the `202 Accepted` response arrives; the
   * resolved value is `undefined` (message-only envelope) — callers toast on
   * completion rather than reading a return value.
   */
  exportStatement(
    payload: ExportSettlementPayload,
    options: ExportSettlementOptions = {},
  ): Observable<undefined> {
    return this.api.post<undefined>(`${this.resourcePath}/export`, payload, {
      context: options.context,
    });
  }
}

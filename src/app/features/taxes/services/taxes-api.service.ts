import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { Tax } from '../models/tax.model';

export interface TaxListQuery {
  page?: number;
  per_page?: number;
}

/**
 * Tax rates, from `Modules/Tax/routes/vendor-api.php`
 * (`Modules/Tax/App/Http/Controllers/Vendor/TaxController`).
 *
 * Both routes are read-only and tenant-scoped server-side; the controller
 * accepts no filter/search query params on `index` (only `per_page`), so
 * this service never sends one. A cross-tenant `show` returns 404, never 403.
 */
@Injectable({ providedIn: 'root' })
export class TaxesApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'taxes';

  list(query: TaxListQuery = {}): Observable<Paginated<Tax> | undefined> {
    return this.api.get<Paginated<Tax>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
      }),
    });
  }

  show(id: number): Observable<Tax | undefined> {
    return this.api.get<Tax>(`${this.resourcePath}/${id}`);
  }
}

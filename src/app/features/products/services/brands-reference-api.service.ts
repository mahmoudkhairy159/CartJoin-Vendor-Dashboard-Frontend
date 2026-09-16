import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { EntitySelectQuery } from '@shared/components/entity-select/entity-select.component';

/**
 * `Modules/Brand/routes/vendor-api.php` — `GET brands`.
 *
 * Read-only, tenant-scoped, active-only (`isActive: 1` merged server-side).
 * No `list-dropdown` companion; the plain paginated index selects `id` plus
 * the translated `name`, matching `DropdownOption`.
 *
 * `BrandController::index()` builds its filter array as
 * `['isActive' => 1, 'tenantId' => $tenantId]` only — `search` is never
 * merged in, so the backend ignores it. `search` is still sent (harmless) so
 * this source behaves like every other `EntitySelectSource`; the picker just
 * always shows the full (tenant-scoped, active) brand list regardless of what
 * is typed, which degrades gracefully rather than erroring.
 */
@Injectable({ providedIn: 'root' })
export class BrandsReferenceApiService {
  constructor(private readonly api: ApiClient) {}

  list(query: EntitySelectQuery): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>('brands', {
      params: toQueryParams({ search: query.search, per_page: query.per_page }),
    });
  }
}

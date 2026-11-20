import { Injectable, inject } from '@angular/core';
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
 * The index serves searchable pages; the detail route resolves saved IDs.
 */
@Injectable({ providedIn: 'root' })
export class BrandsReferenceApiService {
  private readonly api = inject(ApiClient);

  show(id: number): Observable<DropdownOption | undefined> {
    return this.api.get<DropdownOption>('brands/' + id);
  }

  list(query: EntitySelectQuery): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>('brands', {
      params: toQueryParams({ search: query.search, per_page: query.per_page }),
    });
  }
}

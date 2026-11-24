import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { EntitySelectQuery } from '@shared/components/entity-select/entity-select.component';

/**
 * `Modules/Category/routes/vendor-api.php` — `GET category/categories`.
 *
 * Read-only, tenant-scoped (via `X-Tenant-ID`), active-only
 * (`CategoryController::index()` always merges `isActive: 1`). There is no
 * `list-dropdown` companion on this guard, but the plain paginated index
 * already selects `id` plus the translated `name` — exactly the
 * `DropdownOption` shape `entity-select` / `entity-multi-picker` expect — and
 * accepts `search`, so it serves as one directly.
 *
 * `tree` (`GET category/categories/tree`) is not used here: the product form
 * needs a flat searchable picker for `entity-multi-picker`, not a hierarchy
 * widget, and the plain index already returns every active category.
 */
@Injectable({ providedIn: 'root' })
export class CategoriesReferenceApiService {
  private readonly api = inject(ApiClient);

  list(query: EntitySelectQuery): Observable<Paginated<DropdownOption> | undefined> {
    return this.api.get<Paginated<DropdownOption>>('category/categories', {
      params: toQueryParams({ search: query.search, per_page: query.per_page }),
    });
  }
}

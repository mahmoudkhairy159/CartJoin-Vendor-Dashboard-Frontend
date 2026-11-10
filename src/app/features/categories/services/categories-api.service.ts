import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { VendorCategory } from '../models/category.model';

export interface CategoryListQuery {
  page?: number;
  per_page?: number;
  search?: string;
}

/**
 * Vendor-side category catalog —
 * `Modules/Category/routes/vendor-api.php`
 * (`Modules/Category/App/Http/Controllers/Vendor/CategoryController`).
 *
 * Read-only: `GET category/categories`, `GET category/categories/tree`,
 * `GET category/categories/{id}`. Dual-scoped server-side via the workspace
 * `X-Tenant-ID` header (stamped by `tenantIdentityInterceptor`); a
 * cross-tenant `show` returns 404, never 403.
 */
@Injectable({ providedIn: 'root' })
export class CategoriesApiService {
  private readonly api = inject(ApiClient);

  /** The vendor route sits under the module prefix — not bare `/categories`. */
  private readonly resourcePath = 'category/categories';

  list(query: CategoryListQuery = {}): Observable<Paginated<VendorCategory> | undefined> {
    return this.api.get<Paginated<VendorCategory>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
      }),
    });
  }

  show(id: number): Observable<VendorCategory | undefined> {
    return this.api.get<VendorCategory>(`${this.resourcePath}/${id}`);
  }
}

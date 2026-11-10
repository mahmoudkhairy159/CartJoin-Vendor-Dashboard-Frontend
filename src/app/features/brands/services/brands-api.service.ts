import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { VendorBrand } from '../models/brand.model';

export interface BrandListQuery {
  page?: number;
  per_page?: number;
  search?: string;
}

/**
 * Vendor-side brand catalog — `Modules/Brand/routes/vendor-api.php`
 * (`Modules/Brand/App/Http/Controllers/Vendor/BrandController`).
 *
 * Read-only: `GET brands` / `GET brands/{id}`. Dual-scoped server-side —
 * `ResolveVendorTenantMiddleware` resolves the workspace from the
 * `X-Tenant-ID` header (stamped by `tenantIdentityInterceptor`) and
 * `BrandController::index` filters to that tenant's active brands.
 * A cross-tenant `show` returns 404, never 403.
 */
@Injectable({ providedIn: 'root' })
export class BrandsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'brands';

  list(query: BrandListQuery = {}): Observable<Paginated<VendorBrand> | undefined> {
    return this.api.get<Paginated<VendorBrand>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
      }),
    });
  }

  show(id: number): Observable<VendorBrand | undefined> {
    return this.api.get<VendorBrand>(`${this.resourcePath}/${id}`);
  }
}

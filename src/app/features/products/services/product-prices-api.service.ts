import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { ProductPrice } from '../models/product-price.model';

export interface ProductPriceListQuery {
  variantId?: number;
  page?: number;
  per_page?: number;
}

/**
 * `Modules/Pricing/App/Http/Controllers/Vendor/ProductPriceController` —
 * `Modules/Pricing/routes/vendor-api.php` mounts a plain `apiResource`
 * directly on `product-prices` (no module path segment, unlike
 * `product/products`), dual-scoped by `vendor_id` (JWT) and the resolved
 * `X-Tenant-ID` workspace. Full CRUD: index/show/store/update/destroy, all
 * JSON (no multipart fields on this resource).
 *
 * There is no vendor-api filter for "all prices on this product" — prices
 * belong to a variant, and the index route only accepts `variantId` (plus
 * `type`/`minQty`/`active`/`priceRange`/`dateRange`, unused here). Callers
 * list one variant at a time; {@link listForVariant} is the one query this
 * feature's pricing tab needs.
 */
@Injectable({ providedIn: 'root' })
export class ProductPricesApiService extends CrudApiService<ProductPrice> {
  /** No `list-dropdown` companion route on this resource. */
  override readonly listDropdown = undefined as never;
  /** No export/import routes on this resource. */
  override readonly toggleActive = undefined as never;
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    super(inject(ApiClient), 'product-prices');
  }

  listForVariant(
    variantId: number,
    query: { page?: number; per_page?: number } = {},
  ): Observable<Paginated<ProductPrice> | undefined> {
    return this.list({ variantId, ...query });
  }
}

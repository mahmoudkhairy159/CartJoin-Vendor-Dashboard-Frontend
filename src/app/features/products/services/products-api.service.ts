import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { toQueryParams } from '@core/api/query-params.util';
import {
  ProductReviewCommand,
  ProductReviewDecision,
  ProductReviewEvent,
  ProductReviewState,
} from '../models/product-review.model';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { isFormData, toRequestBody } from '@core/api/request-body.util';
import { Paginated } from '@core/models/paginated.model';
import { Product, ProductCreatePayload, ProductUpdatePayload } from '@domain/models/product.model';
import { ProductListQuery } from '../models/product-filters.model';
import { productListParams } from './product-query.util';

export interface ProductWriteOptions {
  context?: HttpContext;
}

/**
 * `Modules/Product/routes/vendor-api.php` — on the module-prefixed path
 * `product/products` (a bare `products` path 404s, same as the tenant
 * surface):
 *
 * ```
 * GET    product/products                    index
 * POST   product/products                    store
 * GET    product/products/{id}                show
 * PUT    product/products/{id}                update
 * DELETE product/products/{id}                destroy
 * POST   product/products/{id}/submit-for-review  submitForReview
 * ```
 *
 * Much narrower than the tenant surface: no `list-dropdown`, no export/import,
 * no publish/unpublish (submit-for-review is the vendor's only lifecycle
 * verb), and no variant or image sub-routes — the single `image` field on
 * store/update is the only image a vendor can set.
 */
@Injectable({ providedIn: 'root' })
export class ProductsApiService extends CrudApiService<Product, number, Product> {
  /** No `toggle-is-active` route — status only moves through submit-for-review. */
  override readonly toggleActive = undefined as never;
  /** No export/import route of any kind on this guard. */
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;
  /** No `list-dropdown` companion on this guard. */
  override readonly listDropdown = undefined as never;

  constructor() {
    super(inject(ApiClient), 'product/products');
  }

  listRecords(query: ProductListQuery = {}): Observable<Paginated<Product> | undefined> {
    return this.list(productListParams(query));
  }

  showRecord(id: number): Observable<Product | undefined> {
    return this.show(id);
  }

  createRecord(
    payload: ProductCreatePayload,
    options: ProductWriteOptions = {},
  ): Observable<Product | undefined> {
    return this.api.post<Product>(this.resourcePath, toRequestBody(payload), options);
  }

  /**
   * PHP does not populate `$_FILES` on a `PUT` multipart body, so an update
   * that carries a new `image` File must ride a `POST` with `_method=PUT`
   * spoofing — exactly what the base class's `updateMultipart()` already
   * does. A payload with no file goes through as an ordinary JSON `PUT`.
   */
  updateRecord(
    id: number,
    payload: ProductUpdatePayload,
    options: ProductWriteOptions = {},
  ): Observable<Product | undefined> {
    const body = toRequestBody(payload);
    // The shared serializer omits upload keys from JSON. An explicit cover
    // removal is a validated nullable attribute on the existing update route;
    // keep it here without changing the multipart upload path.
    if (!isFormData(body) && payload.image === null) body.image = null;
    return isFormData(body)
      ? this.updateMultipart(id, body, options)
      : this.api.put<Product>(`${this.resourcePath}/${id}`, body, options);
  }

  /**
   * `POST product/products/{id}/submit-for-review` — the vendor's only path
   * to `UNDER_REVIEW`, with a revision-bound explanation and immutable receipt.
   */
  reviewState(id: number): Observable<ProductReviewState | undefined> {
    return this.api.get<ProductReviewState>(`${this.resourcePath}/${id}/review`);
  }

  reviewEvents(
    id: number,
    before: number,
  ): Observable<{ items: ProductReviewEvent[]; next_before_id: number | null } | undefined> {
    return this.api.get<{ items: ProductReviewEvent[]; next_before_id: number | null }>(
      `${this.resourcePath}/${id}/review/events`,
      { params: toQueryParams({ before_id: before }) },
    );
  }

  reviewCommand(
    id: number,
    decision: ProductReviewDecision,
    command: ProductReviewCommand,
  ): Observable<ProductReviewState | undefined> {
    return this.api.post<ProductReviewState>(`${this.resourcePath}/${id}/${decision}`, command);
  }

  submitForReview(
    id: number,
    command: ProductReviewCommand,
  ): Observable<ProductReviewState | undefined> {
    return this.reviewCommand(id, 'submit-for-review', command);
  }
}

import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { rangeQueryParams } from '@shared/utils/list-query';
import { ReviewFilters } from '../models/review-filters.model';
import { CreatedIdResponse, Review, ReviewRespondPayload } from '../models/review.model';

export interface ReviewWriteOptions {
  context?: HttpContext;
}

export interface WorkspaceFeatureAccess {
  tenant_id: number;
  features: Array<{ key: string; available: boolean; reason: string }>;
}

export interface ReviewListQuery extends Partial<ReviewFilters> {
  page?: number;
  per_page?: number;
  search?: string;
}

/**
 * Reviews, from `Modules/Review/routes/vendor-api.php`
 * (`Modules/Review/App/Http/Controllers/Vendor/ReviewResponseController`).
 *
 * Wrong-vendor ownership on `show`/`respond` returns 404, never 403.
 */
@Injectable({ providedIn: 'root' })
export class ReviewsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'reviews';

  list(query: ReviewListQuery = {}): Observable<Paginated<Review> | undefined> {
    return this.api.get<Paginated<Review>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        rating: query.rating,
        isVerifiedPurchase: query.isVerifiedPurchase,
        // Product scope, applied **server-side** by `ReviewFilter::productId()`
        // inside the vendor-ownership scope the repository establishes first
        // (`ReviewRepository::listForVendor`), so it can only narrow.
        //
        // A backend without that filter method would silently ignore the
        // parameter and return the vendor's WHOLE review list — the caller
        // would then be showing an unscoped list under a product's name. Any
        // product-scoped presentation depends on this filter existing.
        productId: query.productId,
        // "replied / awaiting reply" — decided by the server, not by counting
        // `responses` on a page the client happens to be holding.
        hasResponse: query.hasResponse,
        ...rangeQueryParams('dateRange', query.dateRange),
      }),
    });
  }

  /** The only route that loads `images` and `responses`. */
  show(id: number): Observable<Review | undefined> {
    return this.api.get<Review>(`${this.resourcePath}/${id}`);
  }

  featureAccess(options: ReviewWriteOptions): Observable<WorkspaceFeatureAccess | undefined> {
    return this.api.get<WorkspaceFeatureAccess>('feature-access', options);
  }

  /**
   * One public reply per review. **One-shot on the backend** — a second call
   * for a review that already has a vendor reply in `responses[]` throws a
   * validation error (`ReviewResponseRepository::vendorReplyExistsForReview()`).
   * The UI must never attempt a second submit; see `pages/review-detail`.
   *
   * Answers only `{id}`, never the full response — the caller re-reads the
   * review (`show`) to confirm what is actually stored.
   */
  respond(
    id: number,
    payload: ReviewRespondPayload,
    options: ReviewWriteOptions = {},
  ): Observable<CreatedIdResponse | undefined> {
    return this.api.post<CreatedIdResponse>(`${this.resourcePath}/${id}/respond`, payload, options);
  }
}

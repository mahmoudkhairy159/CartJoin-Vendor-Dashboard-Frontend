import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { QuestionFilters } from '../models/question-filters.model';
import { CreatedIdResponse, ProductQuestion, QuestionAnswerPayload } from '../models/question.model';

export interface QuestionWriteOptions {
  context?: HttpContext;
}

export interface QuestionListQuery extends Partial<QuestionFilters> {
  page?: number;
  per_page?: number;
  search?: string;
}

/**
 * Product Q&A, from `Modules/Review/routes/vendor-api.php`
 * (`Modules/Review/App/Http/Controllers/Vendor/ProductAnswerController`).
 *
 * Wrong-vendor ownership on `show`/`answer` returns 404, never 403.
 */
@Injectable({ providedIn: 'root' })
export class QuestionsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'questions';

  list(query: QuestionListQuery = {}): Observable<Paginated<ProductQuestion> | undefined> {
    return this.api.get<Paginated<ProductQuestion>>(this.resourcePath, {
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        status: query.status,
        // Product scope, applied **server-side** by
        // `ProductQuestionFilter::productId()` inside the vendor-ownership
        // scope `ProductQuestionRepository::listForVendor` establishes first,
        // so it can only narrow.
        //
        // A backend without that filter method would silently ignore the
        // parameter and return the vendor's WHOLE Q&A queue — an unscoped list
        // presented under a product's name. The filter is load-bearing.
        productId: query.productId,
        // "answered / awaiting answer" — decided by the server.
        hasAnswer: query.hasAnswer,
      }),
    });
  }

  /** The only route that loads `answers`. */
  show(id: number): Observable<ProductQuestion | undefined> {
    return this.api.get<ProductQuestion>(`${this.resourcePath}/${id}`);
  }

  /**
   * Not enforced one-shot server-side (no uniqueness check in
   * `ProductAnswerController::answer()`), but only one POST route exists
   * either way. Answers only `{id}` — never the full answer, never the
   * question — so the caller cannot confirm the stored text from this
   * response alone.
   */
  answer(
    questionId: number,
    payload: QuestionAnswerPayload,
    options: QuestionWriteOptions = {},
  ): Observable<CreatedIdResponse | undefined> {
    return this.api.post<CreatedIdResponse>(`${this.resourcePath}/${questionId}/answer`, payload, options);
  }
}

import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CreatedIdResponse, QuestionAnswerPayload } from '../models/question.model';

export interface QuestionWriteOptions {
  context?: HttpContext;
}

/**
 * Product Q&A, from `Modules/Review/routes/vendor-api.php`
 * (`Modules/Review/App/Http/Controllers/Vendor/ProductAnswerController`).
 *
 * **Answer-only.** Confirmed against the route file and
 * `ReviewServiceInterface`: there is no `GET questions`, no `GET
 * questions/{question}` on this guard — only `POST
 * questions/{question}/answer` exists. `list()`/`show()` are deliberately not
 * implemented here; adding them would call endpoints that do not exist and
 * always 404. If a vendor-scoped question list/show route ships later, add
 * those methods then (mirroring `ReviewsApiService`).
 *
 * Wrong-vendor ownership on `answer` returns 404, never 403.
 */
@Injectable({ providedIn: 'root' })
export class QuestionsApiService {
  private readonly api = inject(ApiClient);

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
    return this.api.post<CreatedIdResponse>(`questions/${questionId}/answer`, payload, options);
  }
}

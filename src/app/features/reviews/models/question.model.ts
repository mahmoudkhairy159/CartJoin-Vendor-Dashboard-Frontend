import { ProductQuestionStatus } from '@domain/enums/product-question-status';
import { ReviewProductSummary } from './review.model';

/**
 * One answer to a product question, as seen through
 * `Modules/Review/App/Http/Resources/User/Review/ProductAnswerResource`
 * (reused on the vendor guard — not vendor-namespaced).
 *
 * `responder_type`/`responder_id` are a polymorphic pair (a vendor admin or a
 * tenant admin answering "as the store"); `is_official` is set from the
 * responder's guard server-side, never client-chosen.
 */
export interface ProductAnswer {
  id: number;
  question_id: number;
  responder_type: string;
  responder_id: number;
  answer: string;
  is_official: boolean;
  helpful_count: number;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * A product question, as seen through
 * `Modules/Review/App/Http/Resources/User/Review/ProductQuestionResource`.
 *
 * Vendor-scoped `GET questions`/`GET questions/{question}` mirror the
 * existing Reviews reads exactly (`ReviewResponseController::index`/`show`),
 * added to `Modules/Review/routes/vendor-api.php` alongside the pre-existing
 * `POST questions/{question}/answer`. `answers` is only populated on `show`
 * (loaded via `whenLoaded`) — a list row's `answers` is `undefined`.
 */
export interface ProductQuestion {
  id: number;
  product_id: number;
  /** Eager-loaded on index and show — names the row instead of a bare id. */
  product?: ReviewProductSummary | null;
  /**
   * Whether the question has been answered, decided server-side.
   *
   * Unlike a review reply this is NOT restricted by responder type: a question
   * the tenant answered "as the store" is answered as far as the vendor's
   * outstanding work goes, and each answer's `is_official` records who said it.
   * Present whenever `answers` is eager-loaded (index and show).
   */
  has_answer?: boolean;
  user_id: number;
  question: string;
  status: ProductQuestionStatus;
  status_label: string | null;
  answers?: ProductAnswer[];
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `POST /questions/{question}/answer` request body
 * (`Modules/Review/App/Http/Requests/Vendor/Review/VendorAnswerQuestionRequest`).
 */
export interface QuestionAnswerPayload {
  answer: string;
}

export const QUESTION_ANSWER_MAX_LENGTH = 3000;

/**
 * `POST /questions/{question}/answer` only answers the new answer's id — the
 * response is `{id}`, never the full answer, never the question. Not
 * enforced one-shot server-side (no uniqueness check in
 * `ProductAnswerController::answer()`), but the UI hides the form after a
 * successful submit anyway for UX consistency, since only one POST route
 * exists either way.
 */
export interface CreatedIdResponse {
  id: number;
}

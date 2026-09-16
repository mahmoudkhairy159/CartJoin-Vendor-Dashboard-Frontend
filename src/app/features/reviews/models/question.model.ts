import { ProductQuestionStatus } from '@domain/enums/product-question-status';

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
 * **No vendor-scoped GET route exists for this resource at all.** Confirmed
 * against `Modules/Review/routes/vendor-api.php`: the only vendor Q&A route is
 * `POST questions/{question}/answer`. There is no `GET questions`, no `GET
 * questions/{question}` — `ReviewServiceInterface` has no
 * `listForVendor`/`findForVendor` counterpart for questions (only
 * `ProductQuestionRepository::findForVendor()` exists, and it is used
 * internally by `ProductAnswerController::answer()` to resolve ownership
 * before the write, never exposed as a read route).
 *
 * This interface is kept for forward-compatibility (it mirrors the real
 * resource fields) and to type the one write payload, but this dashboard has
 * no way to populate it from the API today — see
 * `services/questions-api.service.ts` and `pages/question-detail` for how
 * this gap is handled in the UI.
 */
export interface ProductQuestion {
  id: number;
  product_id: number;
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

import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { ReviewStatus } from '@domain/enums/review-status';

/**
 * A review response (vendor reply or store reply), as seen through
 * `Modules/Review/App/Http/Resources/User/Review/ReviewResponseResource`
 * (reused on the vendor guard — not vendor-namespaced).
 *
 * `replier_type`/`replier_id` are a polymorphic pair — this dashboard never
 * has anything to link them to, they only need to be distinguishable from a
 * customer's own review body when rendered.
 */
export interface ReviewResponse {
  id: number;
  review_id: number;
  replier_type: string;
  replier_id: number;
  body: string;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * A review image, as seen through `ReviewImageResource`.
 */
export interface ReviewImage {
  id: number;
  path: string;
  url?: string | null;
  variants?: ImageSource[];
  sort_order: number;
  created_at: string | null;
}

/** Prefer the API's media URL, with compatibility for old records storing a full URL. */
export function reviewImageUrl(image: ReviewImage): string | null {
  return image.url || (image.path && /^https?:\/\//i.test(image.path) ? image.path : null);
}

/**
 * A review on one of this vendor's products, as seen through `ReviewResource`
 * (`Modules/Review/App/Http/Resources/User/Review`, reused by the vendor
 * guard's `ReviewResponseController`).
 *
 * **No buyer name/email anywhere** — `user_id` is numeric only, unlike the
 * tenant/admin surfaces which eager-load the reviewer's name. `images` and
 * `responses` are only populated on `show` (`->load(['images', 'responses'])`);
 * the list endpoint does not eager-load either relation.
 *
 * Wrong-vendor ownership on `GET /reviews/{id}` returns 404, never 403 — this
 * interface has nothing to represent that state; the page renders a
 * not-found state instead.
 */
/** The `whenLoaded` product summary the vendor review/question resources carry. */
export interface ReviewProductSummary {
  id: number;
  name: string | null;
  sku: string | null;
  slug: string | null;
}

export function reviewProductLabel(id: number, product?: ReviewProductSummary | null): string {
  const name = product?.name?.trim() || product?.sku?.trim();
  return name ? `${name} · #${id}` : `#${id}`;
}

export interface Review {
  id: number;
  product_id: number;
  /** Eager-loaded on index and show — names the row instead of a bare id. */
  product?: ReviewProductSummary | null;
  /**
   * Whether **this vendor** has already replied, decided server-side.
   *
   * Not the same as "`responses` is non-empty": a review may also carry a
   * tenant store-reply, which is not this vendor's outstanding work. Present
   * whenever `responses` is eager-loaded — the vendor controller does so on
   * both index and show — but typed optional because the resource gates it
   * with `whenLoaded()`.
   */
  has_vendor_response?: boolean;
  user_id: number;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  status_label: string | null;
  is_verified_purchase: boolean;
  helpful_count: number;
  images?: ReviewImage[];
  responses?: ReviewResponse[];
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `POST /reviews/{review}/respond` request body
 * (`Modules/Review/App/Http/Requests/Vendor/Review/VendorRespondRequest`).
 */
export interface ReviewRespondPayload {
  body: string;
}

export const REVIEW_RESPONSE_MAX_LENGTH = 3000;

/**
 * `POST /reviews/{review}/respond` only answers the new response row's id —
 * never the full response, and never the review. A caller that wants the
 * posted text back must already hold it (the form's own submitted value); a
 * caller that wants to confirm what is actually stored must re-read the
 * review (`responses[]`).
 */
export interface CreatedIdResponse {
  id: number;
}

/**
 * One review has at most one vendor reply — the backend rejects a second
 * `respond` call for the same review
 * (`ReviewResponseRepository::vendorReplyExistsForReview()`). There is no
 * edit/delete route for a response, ever.
 */
export function hasVendorResponse(
  review: Pick<Review, 'responses' | 'has_vendor_response'> | null,
): boolean {
  if (!review) {
    return false;
  }

  // Prefer the server's own flag: it counts VENDOR replies specifically,
  // whereas `responses` also holds a tenant store-reply, which is not this
  // vendor's outstanding work. Fall back to the relation only when the flag is
  // absent (the resource gates it with `whenLoaded`).
  if (typeof review.has_vendor_response === 'boolean') {
    return review.has_vendor_response;
  }

  return Boolean(review.responses && review.responses.length > 0);
}

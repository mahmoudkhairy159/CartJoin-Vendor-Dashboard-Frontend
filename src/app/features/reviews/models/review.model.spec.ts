import { ReviewStatus } from '@domain/enums/review-status';
import { expectTypeOf } from 'vitest';
import { Review, hasVendorResponse } from './review.model';

it('does not expose buyer identities on the vendor review contract', () => {
  type BuyerKey = 'user' | 'user_id' | 'buyer' | 'buyer_id' | 'customer' | 'customer_id';
  expectTypeOf<Extract<keyof Review, BuyerKey>>().toBeNever();
});

/**
 * R5 — the vendor could not see their own job state. `hasVendorResponse` used
 * to count the `responses` relation, which (a) the list endpoint did not
 * return per-row and (b) also holds a TENANT store-reply, which is not this
 * vendor's outstanding work. The server now decides it.
 */
describe('hasVendorResponse', () => {
  const review = (overrides: Partial<Review> = {}): Review => ({
    id: 1,
    product_id: 501,
    rating: 4,
    title: null,
    body: null,
    status: ReviewStatus.APPROVED,
    status_label: 'Approved',
    is_verified_purchase: true,
    helpful_count: 0,
    created_at: null,
    updated_at: null,
    ...overrides,
  });

  it('prefers the server flag over the responses relation', () => {
    // A tenant store-reply is present, but no VENDOR reply — the flag is the
    // only thing that can tell those apart, so it must win.
    const subject = review({
      has_vendor_response: false,
      responses: [
        {
          id: 5,
          review_id: 1,
          replier_type: 'Modules\\Admin\\App\\Models\\Admin',
          replier_id: 2,
          body: 'Thanks!',
          created_at: null,
          updated_at: null,
        },
      ],
    });

    expect(hasVendorResponse(subject)).toBe(false);
  });

  it('reads true from the server flag', () => {
    expect(hasVendorResponse(review({ has_vendor_response: true }))).toBe(true);
  });

  it('falls back to the responses relation when the flag is absent', () => {
    expect(hasVendorResponse(review({ responses: [] }))).toBe(false);
    expect(
      hasVendorResponse(
        review({
          responses: [
            {
              id: 5,
              review_id: 1,
              replier_type: 'Modules\\VendorAdmin\\App\\Models\\VendorAdmin',
              replier_id: 2,
              body: 'On its way.',
              created_at: null,
              updated_at: null,
            },
          ],
        }),
      ),
    ).toBe(true);
  });

  it('treats a missing review as not replied', () => {
    expect(hasVendorResponse(null)).toBe(false);
  });
});

/** GET /vendors/me/commerce, scoped by the workspace interceptor. */
export interface WorkspaceCommerce {
  fulfillment: {
    timezone?: string;
    /** ISO weekday 1–7. Missing or null means always open, [] means closed. */
    hours?: { day: number; opens: string; closes: string }[] | null;
    delivery_areas?: { country: string; city?: string | null }[];
    branches: { branch_id: number; can_stock: number; can_fulfill: number }[];
  };
  /** SellerPlacements paginates 20 records and only returns the last page. */
  placements: {
    records: {
      id: number;
      product_id: number;
      amount: string | number;
      currency_id: number;
      verified_at: string | null;
      cancelled_at: string | null;
    }[];
    last_page: number;
  };
}

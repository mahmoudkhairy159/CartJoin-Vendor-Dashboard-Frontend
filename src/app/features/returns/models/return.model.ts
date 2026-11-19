import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnStatus } from '@domain/enums/return-status';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';

/**
 * A return, as seen through the vendor-api surface —
 * `Modules/OrderReturn/App/Http/Resources/Vendor/OrderReturn/ReturnRequestResource`.
 *
 * **No customer PII.** No `user_id`, no customer-authored `reason`/`notes`, no
 * shipment tracking — a vendor inspects goods, it is not party to the
 * customer relationship. These fields do not exist on this interface; they
 * are a structural omission, not a conditional one.
 *
 * **Own lines only.** `items` is eager-loaded vendor-scoped server-side
 * (`ReturnService::findForVendor()`), so a multi-vendor return never exposes
 * a sibling vendor's lines here.
 */
/**
 * The `whenLoaded` order summary the return resource carries, same shape the
 * Vendor ShipmentResource uses (`ShipmentOrderSummary`). Absent — not null —
 * when the relation was not eager-loaded, so read it defensively and fall back
 * to the bare `order_id` the resource always carries.
 */
export interface ReturnOrderSummary {
  id: number;
  order_number: string;
}

export interface ReturnItem {
  id: number;
  order_item_id: number;
  /**
   * The immutable checkout snapshot from `order_items`, resolved server-side
   * through the vendor-scoped `items.orderItem` eager-load. `null` only if the
   * order line itself is gone; the columns survive product deletion, so a
   * historical return stays readable.
   */
  product_id: number | null;
  product_name: string | null;
  variant_name: string | null;
  sku: string | null;
  variant_id: number | null;
  quantity_requested: number;
  quantity_received: number | null;
  condition: ReturnItemCondition | null;
  condition_label: string | null;
  restock: boolean | null;
  vendor_recommendation: VendorReturnRecommendation | null;
  vendor_recommendation_label: string | null;
  inspection_notes: string | null;
  inspected_at: string | null;
  restocked_at: string | null;
}

export interface OrderReturn {
  id: number;
  tenant_id: number;
  order_id: number;
  /** Eager-loaded on both index and show — gives the row a readable order number. */
  order?: ReturnOrderSummary | null;
  /** Read-only order reference scoped to this vendor and approved workspace. */
  replacement_order?: ReturnOrderSummary | null;
  return_number: string;
  status: ReturnStatus;
  /** Resolved server-side; the enum's own `label()` returns a translation key. */
  status_label: string | null;
  approved_at: string | null;
  received_at: string | null;
  /** Loaded on show (and index, per the resource), already vendor-scoped. */
  items?: ReturnItem[];
  created_at: string | null;
  updated_at: string | null;
}

/**
 * `POST /returns/{return}/inspect` — one line of the request body
 * (`Modules/OrderReturn/App/Http/Requests/Vendor/OrderReturn/InspectReturnRequest`).
 *
 * Every field but `return_item_id` is optional — a vendor may record a
 * condition, a recommendation, notes, or any combination. **This is advisory
 * only: nothing here can move `ReturnRequest.status`.**
 */
export interface InspectReturnItemPayload {
  return_item_id: number;
  condition?: ReturnItemCondition | null;
  restock?: boolean | null;
  vendor_recommendation?: VendorReturnRecommendation | null;
  inspection_notes?: string | null;
}

export interface InspectReturnPayload {
  items: InspectReturnItemPayload[];
}

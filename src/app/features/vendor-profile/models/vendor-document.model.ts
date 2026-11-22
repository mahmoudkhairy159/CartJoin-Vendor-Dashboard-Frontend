/**
 * `VendorDocumentType` (`Modules/Vendor/App/Enums/VendorDocumentType.php`):
 * 1 = trade_license, 2 = tax_certificate, 3 = bank_statement,
 * 4 = identity_document, 5 = other.
 */
export type VendorDocumentType = 1 | 2 | 3 | 4 | 5;

/**
 * `VendorDocumentStatus` (`Modules/Vendor/App/Enums/VendorDocumentStatus.php`):
 * 1 = pending, 2 = approved, 3 = rejected. Admin-only — the portal cannot set
 * this; it always starts at `pending` on upload.
 */
export type VendorDocumentStatus = 1 | 2 | 3;

/**
 * `VendorDocumentResource` (`Modules/Vendor/App/resources/Vendor/VendorDocument/VendorDocumentResource.php`).
 *
 * The portal can only list/show/create documents (`Modules/Vendor/routes/vendor-api.php`
 * declares no update/destroy route) — the UI must never offer editing or
 * deleting an uploaded document, only uploading a new one.
 */
export interface VendorDocument {
  id: number;
  vendor_id: number;
  type: VendorDocumentType;
  status: VendorDocumentStatus;
  expires_on?: string | null;
  is_expired?: boolean;
  expires_soon?: boolean;
  path: string | null;
  has_file?: boolean;
  url: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * `StoreVendorDocumentRequest` rules — `type` required, `path` a required
 * file (`pdf,jpg,jpeg,png,webp`, max 15000 KB). `vendor_id`/`status` are never
 * accepted from the body.
 */
export interface VendorDocumentPayload {
  type: VendorDocumentType;
  path: File;
  expires_on?: string | null;
}

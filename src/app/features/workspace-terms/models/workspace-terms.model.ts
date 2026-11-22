/** One payout account summary embedded in the workspace terms response. */
export interface WorkspaceTermsPayoutAccount {
  id: number;
  provider: string;
  external_account_reference: string;
  external_account_reference_masked?: string | null;
  is_verified: boolean;
}

/** The active tenant workspace's commercial defaults, read from `tenant_settings`. */
export interface WorkspaceTenantTerms {
  currency_id: number | null;
  timezone: string | null;
  tax_rate: number | string | null;
  vendor_marketplace_enabled: boolean;
  vendor_product_auto_publish: boolean;
  return_window_days: number | null;
}

/**
 * `Modules/Settings/App/resources/Vendor/Settings/VendorTenantContextResource`
 * (`Modules/Settings/routes/vendor-api.php`: `GET settings/tenant-context`).
 * Read-only: the vendor's own `tenant_vendors` relationship (status,
 * commission) for the active workspace, its payout accounts, and the
 * tenant's own commercial defaults. Internal admin `notes` are deliberately
 * absent from the resource.
 */
export interface WorkspaceTerms {
  tenant_id: number | null;
  vendor_id: number | null;
  status: string | null;
  status_label: string | null;
  commission_percentage: number | string | null;
  approved_at: string | null;
  payout_accounts: WorkspaceTermsPayoutAccount[];
  tenant_terms: WorkspaceTenantTerms;
}

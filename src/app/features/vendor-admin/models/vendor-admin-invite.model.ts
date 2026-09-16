/** Computed server-side; never a stored column the client can set directly. */
export type VendorAdminInviteStatus = 'accepted' | 'revoked' | 'expired' | 'pending';

/**
 * `VendorAdminInviteResource` — the token itself is never exposed; it lives
 * only in the emailed accept-invite link's `token` query param.
 */
export interface VendorAdminInvite {
  id: number;
  email: string;
  role_id: number | null;
  status: VendorAdminInviteStatus;
  expires_at: string | null;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

/** `StoreVendorAdminInviteRequest`. */
export interface VendorAdminInviteCreatePayload {
  email: string;
  role_id: number | null;
}

/**
 * `AcceptVendorAdminInviteRequest` — public, unauthenticated. `token` comes
 * from the emailed link's query param, never user-typed; there is no `email`
 * field at all, it is resolved server-side from the token.
 */
export interface VendorAdminInviteAcceptPayload {
  token: string;
  name: string;
  password: string;
  password_confirmation: string;
}

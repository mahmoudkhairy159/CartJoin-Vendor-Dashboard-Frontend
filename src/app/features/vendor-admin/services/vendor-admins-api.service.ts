import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import {
  VendorAdminInvite,
  VendorAdminInviteAcceptPayload,
  VendorAdminInviteCreatePayload,
} from '../models/vendor-admin-invite.model';
import { VendorAdminInviteListQuery, VendorAdminListQuery } from '../models/vendor-admin-filters.model';
import {
  VendorAdminStaff,
  VendorAdminStaffCreatePayload,
  VendorAdminStaffUpdatePayload,
} from '../models/vendor-admin-staff.model';
import { vendorAdminInviteListParams, vendorAdminListParams } from './vendor-admin-query.util';

/**
 * `Modules/VendorAdmin/routes/vendor-api.php` — `/vendor-staff` plus its
 * `invites` sub-resource:
 *
 * ```
 * GET    vendor-staff                          index
 * POST   vendor-staff                          store
 * GET    vendor-staff/{id}                     show
 * PUT    vendor-staff/{id}                     update
 * DELETE vendor-staff/{id}                     destroy
 * PUT    vendor-staff/{id}/toggle-is-active     toggleIsActive
 * POST   vendor-staff/export                   export
 * POST   vendor-staff/import                   import
 * POST   vendor-staff/import/validate          importValidate
 * GET    vendor-staff/invites                  invites.index
 * POST   vendor-staff/invites                  invites.store
 * POST   vendor-staff/invites/{id}/resend       invites.resend
 * DELETE vendor-staff/invites/{id}              invites.destroy (revoke)
 * POST   vendor-staff/invites/accept            invites.accept (PUBLIC)
 * ```
 *
 * `toggleActiveVerb: 'PUT'` — this resource is one of the three that flips
 * `is_active` with `PUT`, not the platform's default `PATCH` (CLAUDE.md hard
 * rule 13).
 *
 * `export` is the platform's **synchronous** pattern (`handleExport()` streams
 * the workbook straight back — no `job_id`, no `export/{job}/status|download`
 * route). Callers must use the inherited `downloadSyncExport()`, never
 * `startExport`/`exportStatus`/`downloadExport` — see `VendorAdminListComponent`.
 *
 * `import` dispatches a queued job and returns `{job_id, file_name,
 * file_size}` (`VendorAdminService::import()`), matching `ImportDispatch` —
 * the inherited `startImport()` is correct as-is.
 *
 * ⚠️ `import/validate` is a KNOWN GAP, not yet fixed: `VendorAdminService::
 * validateImport()` runs `Excel::import()` inline and returns the preview
 * stats **synchronously** (`{success, message, data: ImportPreviewResponse}`,
 * no `job_id`/`status`) — unlike `Modules/Admin`'s `validateImport()`, which
 * dispatches `GenerateAdminsImportPreviewJob` and exposes `GET
 * admins/import/validate/{job}/status` for polling. `Modules/VendorAdmin/
 * routes/vendor-api.php` has no such status route at all. The inherited
 * `startImportValidation()`/`importValidationStatus()` therefore do NOT work
 * for this resource: `parseImportPreviewDispatch()` throws on the sync
 * response (missing `job_id`), and even a compatible response would 404 on
 * the poll. Bringing this module up to the async pattern needs a job-tracking
 * table/enum/job class mirroring Admin's — real backend work, out of scope
 * for a wiring fix. Do not wire a "validate" button against this resource
 * until that lands.
 */
@Injectable({ providedIn: 'root' })
export class VendorAdminsApiService extends CrudApiService<VendorAdminStaff> {
  constructor(api: ApiClient) {
    super(api, 'vendor-staff', { toggleActiveVerb: 'PUT' });
  }

  listRecords(query: VendorAdminListQuery = {}): Observable<Paginated<VendorAdminStaff> | undefined> {
    return this.list(vendorAdminListParams(query));
  }

  showRecord(id: number): Observable<VendorAdminStaff | undefined> {
    return this.show(id);
  }

  createRecord(payload: VendorAdminStaffCreatePayload): Observable<VendorAdminStaff | undefined> {
    return this.create(payload as unknown as Partial<VendorAdminStaff>);
  }

  updateRecord(
    id: number,
    payload: VendorAdminStaffUpdatePayload,
  ): Observable<VendorAdminStaff | undefined> {
    return this.update(id, payload as unknown as Partial<VendorAdminStaff>);
  }

  // --- Invites ---

  listInvites(
    query: VendorAdminInviteListQuery = {},
  ): Observable<Paginated<VendorAdminInvite> | undefined> {
    return this.api.get<Paginated<VendorAdminInvite>>(`${this.resourcePath}/invites`, {
      params: vendorAdminInviteListParams(query) as Record<string, string | number>,
    });
  }

  invite(payload: VendorAdminInviteCreatePayload): Observable<VendorAdminInvite | undefined> {
    return this.api.post<VendorAdminInvite>(`${this.resourcePath}/invites`, payload);
  }

  resendInvite(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/invites/${id}/resend`);
  }

  revokeInvite(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.resourcePath}/invites/${id}`);
  }

  /**
   * `POST vendor-staff/invites/accept` — PUBLIC, unauthenticated. Called before
   * any session exists (no bearer token, no active tenant workspace), the same
   * way `AuthApiService.login()` is: `ApiClient` never requires a token to be
   * present, `auth-token.interceptor.ts` simply omits the header when there is
   * none, and this path is added to `tenantIdentityInterceptor`'s exemption
   * list so it is never sent an `X-Tenant-ID` it has no workspace to supply.
   */
  acceptInvite(payload: VendorAdminInviteAcceptPayload): Observable<void | undefined> {
    return this.api.post<void>(`${this.resourcePath}/invites/accept`, payload);
  }
}

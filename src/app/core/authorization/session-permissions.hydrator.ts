import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { SessionStore } from '@core/auth/session.store';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRole } from '@domain/models/vendor-role.model';

/**
 * Fills in the signed-in actor's permission list, which the session payload omits.
 *
 * `VendorAdminResource` — the shape login and `/auth/get-info` embed — is expected
 * to carry `permission_type` but not `permissions`, mirroring the tenant
 * dashboard's `BaseTenantRoleResource`. Only `GET /vendor-roles/{id}` returns
 * the list, so a CUSTOM role arrives at the client with no way to know what it
 * actually grants. {@link PermissionService} copes by running permissively;
 * this hydrator turns that guess into the real answer whenever it can.
 *
 * Best effort by design. The lookup itself is gated on `roles.show` (or its
 * vendor-ACL equivalent, unconfirmed — see the Phase 1 plan §6), which a
 * restricted role may well lack, so a 403 here is an expected outcome and not
 * an error: it is swallowed silently (no toast, no spinner) and gating stays
 * permissive. The server enforces every request regardless.
 */
@Injectable({ providedIn: 'root' })
export class SessionPermissionsHydrator {
  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionStore);

  /**
   * Resolves to `true` when the session now holds an authoritative permission
   * list, `false` when gating remains permissive.
   */
  hydrate(): Observable<boolean> {
    const vendorAdmin = this.session.vendorAdmin();
    const role = vendorAdmin?.role;

    // Nothing to resolve: no session, an ALL role (which grants everything
    // regardless), or a list that already arrived.
    if (!vendorAdmin || !role) {
      return of(false);
    }
    if (role.permission_type === VendorRolePermissionType.ALL) {
      return of(true);
    }
    if (role.permissions !== undefined) {
      return of(true);
    }

    return this.api
      .get<VendorRole>(`/vendor-roles/${role.id}`, {
        context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true).set(SKIP_GLOBAL_LOADING, true),
      })
      .pipe(
        map((resolved) => {
          if (!resolved || resolved.permissions === undefined) {
            return false;
          }

          this.session.setVendorAdmin({
            ...vendorAdmin,
            role: { ...role, permissions: resolved.permissions },
          });
          return true;
        }),
        catchError(() => of(false)),
      );
  }
}

import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, switchMap, tap } from 'rxjs';

import { AuthApiService } from '@features/auth/services/auth-api.service';
import { SessionPermissionsHydrator } from '@core/authorization/session-permissions.hydrator';
import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { LoginRequest, SessionCredential } from './auth.models';
import { RefreshScheduler } from './refresh.scheduler';
import { SessionStore } from './session.store';
import { TokenStorage } from './token.storage';
import { WorkspaceStore } from './workspace.store';
import { WorkspacesApiService } from './workspaces-api.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApiService);
  private readonly session = inject(SessionStore);
  private readonly storage = inject(TokenStorage);
  private readonly scheduler = inject(RefreshScheduler);
  private readonly permissionsHydrator = inject(SessionPermissionsHydrator);
  private readonly workspaces = inject(WorkspaceStore);
  private readonly workspacesApi = inject(WorkspacesApiService);
  private readonly router = inject(Router);

  /**
   * Signs in, then completes the session identity, then discovers which
   * tenant marketplace(s) the vendor admin may act on.
   *
   * `Vendor\AuthService::login` returns the model without eager-loading the
   * role, and `VendorAdminResource` wraps `role` in `whenLoaded()`, so the
   * login response carries no permission list. So the flow is: store the
   * credential, then `/auth/get-info` (which does load the role), hydrate the
   * role's permission list, then — only once the identity is known — load the
   * approved workspace list via `GET /vendor/tenant-workspaces`, which has no
   * `X-Tenant-ID` requirement of its own.
   */
  login(payload: LoginRequest): Observable<VendorAdmin> {
    return this.api.login(payload).pipe(
      map((response) => {
        if (!response) {
          throw new Error('Login response did not include session data.');
        }

        const credential = this.session.setCredentialFromToken(response);
        this.storage.write(credential);
        this.session.setVendorAdmin(response.vendor_admin);
        this.schedule(credential);
        return response.vendor_admin;
      }),
      switchMap((vendorAdmin) =>
        this.getInfo().pipe(
          catchError(() => of(vendorAdmin)),
          switchMap(() => this.hydratePermissions(vendorAdmin)),
          switchMap((admin) => this.loadWorkspaces().pipe(map(() => admin))),
        ),
      ),
    );
  }

  /**
   * Fills in the role's permission list, best effort.
   *
   * Resolves to the freshest identity in the store either way: a failure here
   * leaves gating permissive rather than breaking the sign-in.
   */
  private hydratePermissions(fallback: VendorAdmin): Observable<VendorAdmin> {
    return this.permissionsHydrator
      .hydrate()
      .pipe(map(() => this.session.vendorAdmin() ?? fallback));
  }

  /** Best effort: an empty/failed fetch just leaves the workspace picker/empty-state to handle it. */
  private loadWorkspaces(): Observable<boolean> {
    return this.workspacesApi.list().pipe(
      tap((list) => this.workspaces.setWorkspaces(list)),
      map(() => true),
      catchError(() => {
        this.workspaces.setWorkspaces([]);
        return of(false);
      }),
    );
  }

  logout(): Observable<void | undefined> {
    return this.api.logout().pipe(
      catchError(() => of(undefined)),
      finalize(() => this.clearSession()),
    );
  }

  refreshToken(): Observable<SessionCredential> {
    return this.api.refreshToken().pipe(
      map((response) => {
        if (!response) {
          throw new Error('Refresh response did not include a credential.');
        }

        const credential = this.session.setCredentialFromToken(response);
        this.storage.write(credential);
        this.schedule(credential);
        return credential;
      }),
    );
  }

  getInfo(): Observable<VendorAdmin> {
    return this.api.getInfo().pipe(
      map((vendorAdmin) => {
        if (!vendorAdmin) {
          throw new Error('Current vendor administrator response was empty.');
        }

        this.session.setVendorAdmin(vendorAdmin);
        return vendorAdmin;
      }),
    );
  }

  /**
   * Restores a session from storage on app boot, then re-validates the
   * previously selected workspace: if the persisted `activeTenantId` is no
   * longer among the freshly fetched `availableWorkspaces`, `setWorkspaces`
   * leaves it null so `workspace.guard.ts` routes to re-selection instead of
   * letting subsequent vendor-api calls 404 against a stale tenant.
   */
  restore(): Observable<VendorAdmin | null> {
    const credential = this.storage.read();
    if (!credential) {
      return of(null);
    }

    this.session.setRestoring(true);
    this.session.setCredential(credential);
    this.schedule(credential);

    return this.getInfo().pipe(
      tap((vendorAdmin) => this.session.setVendorAdmin(vendorAdmin)),
      // `/auth/get-info` loads the role but not its permission list; resolve it
      // before any guard runs against the restored session.
      switchMap((vendorAdmin) => this.hydratePermissions(vendorAdmin)),
      switchMap((vendorAdmin) => this.loadWorkspaces().pipe(map(() => vendorAdmin))),
      catchError(() => {
        this.clearSession();
        return of(null);
      }),
      finalize(() => this.session.setRestoring(false)),
    );
  }

  clearSession(): void {
    this.scheduler.cancel();
    this.storage.clear();
    this.session.clear();
    this.workspaces.clear();
  }

  closeSessionAndRedirect(): void {
    this.clearSession();
    void this.router.navigate(['/auth/login']);
  }

  private schedule(credential: SessionCredential): void {
    this.scheduler.schedule(credential.expiresAt, () => this.refreshToken());
  }
}

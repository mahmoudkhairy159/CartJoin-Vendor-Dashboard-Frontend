import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  defer,
  shareReplay,
  throwError,
  Observable,
  catchError,
  finalize,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';

import { AuthApiService } from '@features/auth/services/auth-api.service';
import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { LoginRequest, SessionCredential } from './auth.models';
import { RefreshScheduler } from './refresh.scheduler';
import { SessionStore } from './session.store';
import { TokenStorage } from './token.storage';
import { WorkspaceStore } from './workspace.store';
import { WorkspacesApiService } from './workspaces-api.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private refreshInFlight: Observable<SessionCredential> | null = null;
  private readonly api = inject(AuthApiService);
  private readonly session = inject(SessionStore);
  private readonly storage = inject(TokenStorage);
  private readonly scheduler = inject(RefreshScheduler);
  private readonly workspaces = inject(WorkspaceStore);
  private readonly workspacesApi = inject(WorkspacesApiService);
  private readonly router = inject(Router);

  /** Store the authenticated identity before restoring its workspace selection. */
  login(payload: LoginRequest): Observable<VendorAdmin> {
    return this.api.login(payload).pipe(
      map((response) => {
        if (!response) {
          throw new Error('Login response did not include session data.');
        }

        this.session.setCredential(null);
        const credential = this.session.setCredentialFromToken(response);
        this.storage.write(credential);
        this.session.setVendorAdmin(response.vendor_admin);
        this.schedule(credential);
        return response.vendor_admin;
      }),
      switchMap((vendorAdmin) => this.loadWorkspaces().pipe(map(() => vendorAdmin))),
    );
  }

  /** Best effort: an empty/failed fetch just leaves the workspace picker/empty-state to handle it. */
  private loadWorkspaces(): Observable<boolean> {
    return this.workspacesApi.list(1, 20, this.workspaces.preferredTenantId()).pipe(
      tap((page) => this.workspaces.setWorkspacePage(page)),
      map(() => true),
      catchError(() => {
        this.workspaces.clear();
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
    this.refreshInFlight ??= defer(() => {
      const initial = this.session.credential();
      return this.storage.withRefreshLock(() => {
        const latest = this.storage.read();
        if (!initial || !latest) return throwError(() => new Error('Session ended.'));
        if (latest.token !== initial.token) {
          if (!initial.sessionId || latest.sessionId !== initial.sessionId) {
            return throwError(() => new Error('Session changed in another tab.'));
          }
          // Another tab already rotated this same sign-in. Never refresh its
          // blacklisted predecessor or replay a request into a different login.
          this.session.setCredential(latest);
          this.schedule(latest);
          return of(latest);
        }
        return this.api.refreshToken().pipe(
          map((response) => {
            if (!response) throw new Error('Refresh response did not include a credential.');
            // Logout/account-switch while a response was in flight wins.
            if (this.storage.read()?.token !== initial.token) {
              throw new Error('Session changed during renewal.');
            }
            const credential = this.session.setCredentialFromToken(response);
            this.storage.write(credential);
            this.schedule(credential);
            return credential;
          }),
        );
      });
    }).pipe(
      finalize(() => {
        this.refreshInFlight = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.refreshInFlight;
  }

  getInfo(background = false): Observable<VendorAdmin> {
    return defer(() => {
      const initial = this.session.credential();
      const response = background ? this.api.getInfo(true) : this.api.getInfo();
      return response.pipe(map((vendorAdmin) => {
        if (!vendorAdmin) {
          throw new Error('Current vendor administrator response was empty.');
        }
        const current = this.session.credential();
        if (current !== initial && (!initial?.sessionId || current?.sessionId !== initial.sessionId)) {
          throw new Error('Session changed while loading the current administrator.');
        }
        this.session.setVendorAdmin(vendorAdmin);
        return vendorAdmin;
      }));
    });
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
    this.storage.clear(this.session.credential());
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

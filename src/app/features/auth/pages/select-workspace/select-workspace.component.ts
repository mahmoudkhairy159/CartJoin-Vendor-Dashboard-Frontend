import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { Workspace, WorkspaceStore } from '@core/auth/workspace.store';
import { WorkspacesApiService } from '@core/auth/workspaces-api.service';
import { ApiError } from '@core/models/api-error.model';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent, PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';

/**
 * Shown after login when a vendor admin is approved on more than one tenant
 * marketplace (Phase 1 plan §2.1). Picking one calls
 * `WorkspaceStore.selectWorkspace()`, which persists the choice and unblocks
 * `workspace.guard.ts`, then navigates into the authenticated shell.
 *
 * The list normally arrives with the session (`AuthService.restore()` runs in
 * an app initialiser and fills `WorkspaceStore`), so there is usually nothing
 * to fetch here. The one case that is not covered is a direct hit on this URL
 * after that boot fetch failed — `loadWorkspaces()` swallows the failure into
 * an empty list — which used to render a titled card with nothing in it at
 * all. So the screen owns a re-fetch of its own, and the loading / error /
 * empty branches below are what that re-fetch can produce.
 *
 * The rows are the primary choice and carry the visual weight; sign-out is a
 * quiet text button under them, deliberately not a second call to action.
 */
@Component({
  selector: 'app-select-workspace',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    AuthCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    PaginatorComponent,
    UserInfoComponent,
  ],
  template: `
    <app-auth-card
      [title]="'auth.selectWorkspace.title' | translate"
      [subtitle]="'auth.selectWorkspace.subtitle' | translate"
    >
      <div class="workspace-picker" [attr.aria-busy]="loading()">
        @if (loading() && workspaces().length === 0) {
          <app-loading-block kind="table-row" [columns]="2" [label]="'auth.selectWorkspace.loading' | translate" [repeat]="3" />
        } @else if (errorMessage(); as message) {
          <app-error-state
            [title]="'auth.selectWorkspace.errorTitle' | translate"
            [message]="message | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        } @else if (workspaces().length === 0) {
          <app-empty-state
            icon="ri-store-3-line"
            [title]="'auth.selectWorkspace.emptyTitle' | translate"
            [description]="'auth.selectWorkspace.emptyBody' | translate"
            [actionLabel]="'actions.retry' | translate"
            (action)="reload()"
          />
        } @else {
          <h3 class="workspace-picker__legend">
            {{ 'auth.selectWorkspace.listTitle' | translate }}
          </h3>
          <ul class="workspace-picker__list" data-testid="workspace-list">
            @for (workspace of workspaces(); track workspace.tenantId) {
              <li>
                <button
                  type="button"
                  class="workspace-option app-pressable"
                  [attr.data-testid]="'workspace-option-' + workspace.tenantId"
                  [attr.aria-label]="
                    'auth.selectWorkspace.chooseAria' | translate: { name: workspace.name }
                  "
                  (click)="select(workspace)"
                  [disabled]="loading()"
                >
                  <app-user-info
                    class="workspace-option__identity"
                    shape="rounded"
                    [name]="workspace.name"
                    [subtitle]="workspace.code"
                    [imageUrl]="workspace.logoUrl"
                  />
                  <i class="ri-arrow-right-s-line workspace-option__chevron" aria-hidden="true"></i>
                </button>
              </li>
            }
          </ul>
          @if (workspaceStore.workspacePage(); as page) {
            @if (page.pagination.last_page > 1) {
              <app-paginator [data]="page" [pageSizeOptions]="[20, 50, 100]" (pageChange)="load($event)" />
            }
          }
        }
      </div>

      <div class="workspace-picker__footer">
        <button
          type="button"
          mat-button
          class="tagus"
          data-testid="workspace-sign-out"
          [disabled]="signingOut()"
          (click)="signOut()"
        >
          {{
            (signingOut() ? 'auth.selectWorkspace.signingOut' : 'auth.selectWorkspace.signOut')
              | translate
          }}
        </button>
      </div>
    </app-auth-card>
  `,
  styleUrl: './select-workspace.component.scss',
})
export class SelectWorkspaceComponent {
  readonly workspaceStore = inject(WorkspaceStore);
  private readonly workspacesApi = inject(WorkspacesApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly workspaces = this.workspaceStore.availableWorkspaces;
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly signingOut = signal(false);

  constructor() {
    // Only when the boot fetch left nothing behind: an already-populated list
    // must not be refetched, or every arrival here would flash a skeleton over
    // data that is already correct.
    if (this.workspaces().length === 0) {
      this.reload();
    }
  }


  reload(): void {
    this.load({ page: 1, per_page: 20 });
  }

  load({ page, per_page }: PaginatorPageEvent): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.workspacesApi
      .list(page, per_page, this.workspaceStore.preferredTenantId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.loading.set(false);
          if (result.pagination.total > 0 && page > result.pagination.last_page) {
            this.load({ page: result.pagination.last_page, per_page });
            return;
          }
          this.workspaceStore.setWorkspacePage(result);
          if (this.workspaceStore.activeTenantId() !== null) {
            void this.router.navigateByUrl('/');
          }
        },
        error: (error: ApiError) => {
          // Deliberately *not* `apiErrorMessage`. That helper's taxonomy is
          // about the vendor-api's tenant-scoped surface — 403 "Unauthorized",
          // the tenant-scope 404 — and none of it applies here:
          // `GET /tenant-workspaces` is the one endpoint exempt from
          // `ResolveVendorTenantMiddleware`, and it runs before a workspace
          // exists to be scoped to. This screen's own copy ("we could not load
          // your workspaces") says more than "the server could not complete
          // the request" would.
          this.errorMessage.set(error?.message || 'auth.selectWorkspace.errorBody');
          this.loading.set(false);
        },
      });
  }

  select(workspace: Workspace): void {
    this.workspaceStore.selectWorkspace(workspace.tenantId);
    void this.router.navigateByUrl('/');
  }

  /**
   * `AuthService.logout()` clears the session in a `finalize`, so both arms
   * land on the login screen; the busy flag is what stops a second click
   * firing a second revoke while the first is still in flight.
   */
  signOut(): void {
    if (this.signingOut()) {
      return;
    }

    this.signingOut.set(true);
    this.auth
      .logout()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.signingOut.set(false);
          void this.router.navigate(['/auth/login']);
        },
        error: () => {
          this.signingOut.set(false);
          void this.router.navigate(['/auth/login']);
        },
      });
  }
}

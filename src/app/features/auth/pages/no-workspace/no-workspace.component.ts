import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { WorkspacesApiService } from '@core/auth/workspaces-api.service';
import { ToastService } from '@core/notifications/toast.service';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';

/**
 * Shown when `GET /vendor/tenant-workspaces` returns zero rows: the vendor
 * admin has signed in successfully but is not approved on any tenant
 * marketplace. Reuses the shared `empty-state` component per the Phase 1 plan
 * §2 rather than inventing bespoke markup for a one-off screen.
 *
 * The copy deliberately does not claim an application is "pending". The
 * endpoint returns *approved* rows only (see `workspaces-api.service.ts`), so
 * this screen genuinely cannot tell "never applied" from "applied, awaiting
 * approval" — saying "we're reviewing your application" would be inventing a
 * state the client has no evidence for.
 *
 * "Check again" re-runs the same call, because approval happens on the
 * marketplace's side with nothing pushed to this client: without it the only
 * way to discover an approval is to sign out and back in.
 */
@Component({
  selector: 'app-no-workspace',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    AuthCardComponent,
    EmptyStateComponent,
    LoadingBlockComponent,
  ],
  template: `
    <app-auth-card [title]="'auth.noWorkspace.title' | translate">
      <div [attr.aria-busy]="checking()">
        @if (checking()) {
          <app-loading-block [label]="'auth.noWorkspace.checking' | translate" [repeat]="2" />
        } @else {
          <app-empty-state
            icon="ri-store-3-line"
            [title]="'auth.noWorkspace.heading' | translate"
            [description]="'auth.noWorkspace.body' | translate"
            [actionLabel]="'auth.noWorkspace.checkAgain' | translate"
            (action)="checkAgain()"
          />
        }
      </div>

      <div class="no-workspace__footer">
        <button
          type="button"
          mat-button
          class="tagus"
          data-testid="no-workspace-sign-out"
          [disabled]="signingOut()"
          (click)="signOut()"
        >
          {{
            (signingOut() ? 'auth.noWorkspace.signingOut' : 'auth.noWorkspace.signOut') | translate
          }}
        </button>
      </div>
    </app-auth-card>
  `,
  styles: `
    /* Sign-out stays a quiet escape under the empty state's own CTA. */
    .no-workspace__footer {
      display: flex;
      justify-content: center;
      margin-block-start: 20px;
    }
  `,
})
export class NoWorkspaceComponent {
  private readonly auth = inject(AuthService);
  private readonly workspaceStore = inject(WorkspaceStore);
  private readonly workspacesApi = inject(WorkspacesApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly checking = signal(false);
  readonly signingOut = signal(false);

  checkAgain(): void {
    if (this.checking()) {
      return;
    }

    this.checking.set(true);
    this.workspacesApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.checking.set(false);
          this.workspaceStore.setWorkspacePage(page);

          if (page.pagination.total === 0) {
            this.toast.info('auth.noWorkspace.stillNone');
            return;
          }

          // One approved marketplace selects itself inside the store; more
          // than one still needs the picker.
          void this.router.navigateByUrl(
            this.workspaceStore.activeTenantId() === null ? '/auth/select-workspace' : '/',
          );
        },
        error: () => {
          this.checking.set(false);
          this.toast.error('auth.noWorkspace.checkFailed');
        },
      });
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

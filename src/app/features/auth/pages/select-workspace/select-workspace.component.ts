import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { Workspace, WorkspaceStore } from '@core/auth/workspace.store';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';

/**
 * Shown after login when a vendor admin is approved on more than one tenant
 * marketplace (Phase 1 plan §2.1). Picking one calls
 * `WorkspaceStore.selectWorkspace()`, which persists the choice and unblocks
 * `workspace.guard.ts`, then navigates into the authenticated shell.
 */
@Component({
  selector: 'app-select-workspace',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AuthCardComponent, EntityCardComponent],
  template: `
    <app-auth-card
      [title]="'auth.selectWorkspace.title' | translate"
      [subtitle]="'auth.selectWorkspace.subtitle' | translate"
    >
      <app-entity-card [title]="'auth.selectWorkspace.listTitle' | translate">
        <ul class="ps-0 mt-0" style="list-style: none">
          @for (workspace of workspaces(); track workspace.tenantId) {
            <li class="mb-12">
              <button
                type="button"
                class="tagus w-100 d-flex align-items-center gap-8 p-12 text-start"
                (click)="select(workspace)"
              >
                @if (workspace.logoUrl) {
                  <img [src]="workspace.logoUrl" alt="" width="32" height="32" />
                }
                <span>
                  <span class="d-block fw-semibold">{{ workspace.name }}</span>
                  @if (workspace.code) {
                    <span class="d-block gray-color">{{ workspace.code }}</span>
                  }
                </span>
              </button>
            </li>
          }
        </ul>
      </app-entity-card>

      <button type="button" class="tagus mt-15" (click)="signOut()">
        {{ 'auth.selectWorkspace.signOut' | translate }}
      </button>
    </app-auth-card>
  `,
})
export class SelectWorkspaceComponent {
  private readonly workspaceStore = inject(WorkspaceStore);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly workspaces = this.workspaceStore.availableWorkspaces;

  select(workspace: Workspace): void {
    this.workspaceStore.selectWorkspace(workspace.tenantId);
    void this.router.navigateByUrl('/dashboard');
  }

  signOut(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/auth/login']));
  }
}

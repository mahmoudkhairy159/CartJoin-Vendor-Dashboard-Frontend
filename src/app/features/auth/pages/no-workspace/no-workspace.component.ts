import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';

/**
 * Shown when `GET /vendor/tenant-workspaces` returns zero rows: the vendor
 * admin has signed in successfully but is not (yet) approved on any tenant
 * marketplace. Reuses the shared `empty-state` component per the Phase 1 plan
 * §2 rather than inventing bespoke markup for a one-off screen.
 */
@Component({
  selector: 'app-no-workspace',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AuthCardComponent, EmptyStateComponent],
  template: `
    <app-auth-card [title]="'auth.noWorkspace.title' | translate">
      <app-empty-state
        icon="ri-store-3-line"
        [title]="'auth.noWorkspace.heading' | translate"
        [description]="'auth.noWorkspace.body' | translate"
        [actionLabel]="'auth.noWorkspace.signOut' | translate"
        (action)="signOut()"
      />
    </app-auth-card>
  `,
})
export class NoWorkspaceComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  signOut(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/auth/login']));
  }
}

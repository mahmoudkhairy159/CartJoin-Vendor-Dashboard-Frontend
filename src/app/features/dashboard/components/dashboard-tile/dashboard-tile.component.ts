import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { SkeletonComponent } from '@shared/components/skeleton/skeleton.component';

/**
 * One widget's lifecycle.
 *
 * - `loading` — the skeleton, while the parent's `forkJoin` is still settling.
 * - `ready` — data rendered via the projected content.
 * - `unavailable` — a 404 from the widget endpoint: an **in-band** state, not
 *   an error (a deployment predating a key, or an out-of-contract period).
 * - `error` — anything else: an inline error with a retry, scoped to this
 *   tile only — a failing widget must never blank the other four.
 */
export type DashboardTileStatus = 'loading' | 'ready' | 'unavailable' | 'error';

/**
 * One Tagus `tagus-card` around a single dashboard widget, owning that
 * widget's own loading/error/unavailable treatment so `DashboardComponent`
 * composes five cards and never repeats the state switch.
 */
@Component({
  selector: 'app-dashboard-tile',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, TranslatePipe, ErrorStateComponent, SkeletonComponent],
  template: `
    <mat-card class="tagus-card mb-25 dashboard-tile" [attr.data-testid]="'dashboard-widget-' + widgetKey()">
      <mat-card-header class="border-bottom">
        <div class="dashboard-tile__heading">
          <h5 class="mb-0">{{ title() }}</h5>
          @if (subtitle(); as copy) {
            <span class="dashboard-tile__subtitle gray-color">{{ copy }}</span>
          }
        </div>
      </mat-card-header>

      <mat-card-content>
        @switch (status()) {
          @case ('loading') {
            <app-skeleton
              [attr.data-testid]="'dashboard-widget-skeleton-' + widgetKey()"
              [repeat]="skeletonRows()"
            />
          }
          @case ('error') {
            <app-error-state
              [attr.data-testid]="'dashboard-widget-error-' + widgetKey()"
              [title]="'dashboard.widgets.error.title' | translate"
              [message]="errorMessage() | translate"
              [retryLabel]="'dashboard.widgets.retry' | translate"
              (retry)="retry.emit()"
            />
          }
          @case ('unavailable') {
            <p
              class="gray-color mb-0 dashboard-tile__unavailable"
              [attr.data-testid]="'dashboard-widget-unavailable-' + widgetKey()"
            >
              <i class="ri-eye-off-line" aria-hidden="true"></i>
              {{ 'dashboard.widgets.unavailable' | translate }}
            </p>
          }
          @default {
            <ng-content />
          }
        }
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .dashboard-tile {
      height: calc(100% - 25px);
    }

    .dashboard-tile__heading {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }

    .dashboard-tile__subtitle {
      font-size: 12.5px;
    }

    .dashboard-tile__unavailable {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
    }
  `,
})
export class DashboardTileComponent {
  readonly widgetKey = input.required<string>();
  readonly status = input.required<DashboardTileStatus>();
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly errorMessage = input('errors.generic');
  readonly skeletonRows = input(3);
  readonly retry = output<void>();
}

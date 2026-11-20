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
 *   tile only.
 *
 * The landing screen does **not** use `error` today: one `GET
 * dashboard/summary` backs all five slices, so a transport failure is shared
 * by every tile and `DashboardComponent` hoists it to a single page-level
 * error with a single retry rather than four tile-scoped controls that would
 * each secretly reload the whole page. The state stays here for the per-key
 * endpoint, where a genuinely tile-scoped retry is possible.
 */
export type DashboardTileStatus = 'loading' | 'ready' | 'unavailable' | 'error';

/**
 * One Tagus `tagus-card` around a single dashboard widget, owning that
 * widget's own loading/error/unavailable treatment so `DashboardComponent`
 * composes its KPI row and never repeats the state switch.
 */
@Component({
  selector: 'app-dashboard-tile',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, TranslatePipe, ErrorStateComponent, SkeletonComponent],
  template: `
    <mat-card
      class="tagus-card mb-25 dashboard-tile"
      [class.dashboard-tile--flush]="flush()"
      [class.dashboard-tile--flush-content]="flushContent()"
      [attr.data-testid]="'dashboard-widget-' + widgetKey()"
    >
      @if (title(); as heading) {
        <mat-card-header class="border-bottom">
          <div class="dashboard-tile__heading">
            <h2 class="h5 mb-0">{{ heading }}</h2>
            @if (subtitle(); as copy) {
              <span class="dashboard-tile__subtitle gray-color">{{ copy }}</span>
            }
          </div>
          <div class="dashboard-tile__actions">
            <ng-content select="[tileActions]" />
          </div>
        </mat-card-header>
      }

      <mat-card-content>
        @switch (status()) {
          @case ('loading') {
            <app-skeleton
              [attr.data-testid]="'dashboard-widget-skeleton-' + widgetKey()"
              [kind]="widgetKey() === 'sales_trend' ? 'chart' : skeletonKind()"
              [repeat]="widgetKey() === 'sales_trend' ? 1 : skeletonRows()"
              [style.--cj-skeleton-chart-size]="'18rem'"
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
      height: 100%;
    }

    .dashboard-tile {
      height: calc(100% - var(--appSpace6));
    }

    .dashboard-tile__heading {
      display: flex;
      flex-direction: column;
      gap: var(--appSpace1);
      min-width: 0;
    }

    /*
     * The header is a flex row so a "view all" link sits opposite the title.
     * An auto inline-start margin rather than space-between, because the
     * header is also used with no actions at all and a lone title should not
     * be pushed anywhere.
     */
    .dashboard-tile__actions {
      display: flex;
      align-items: center;
      gap: var(--appSpace2);
      margin-inline-start: auto;
    }

    /*
     * A tile whose whole body is a table: the table draws its own row rules
     * to the card's edge, so the content padding that suits a chart or a KPI
     * would leave a visible gutter beside every rule.
     */
    .dashboard-tile--flush mat-card-content {
      padding-inline: 0;
      padding-bottom: 0;
    }

    .dashboard-tile--flush-content {
      min-block-size: 12rem;
      padding: 0 !important;
    }

    .dashboard-tile--flush-content mat-card-content {
      padding: 0;
    }

    .dashboard-tile--flush-content app-skeleton {
      display: block;
      padding: var(--appSpace5);
    }

    .dashboard-tile__subtitle {
      font-size: var(--appTextSmall);
    }

    .dashboard-tile__unavailable {
      display: flex;
      align-items: center;
      gap: var(--appSpace2);
      font-size: var(--appTextSmall);
    }
  `,
})
export class DashboardTileComponent {
  readonly widgetKey = input.required<string>();
  readonly status = input.required<DashboardTileStatus>();
  /**
   * Optional: a KPI tile wraps a single `app-stat-card` that already carries
   * the metric's own label and basis, and repeating that label in a card
   * header above it would put the same words on screen twice. A tile with no
   * `title` renders no header at all.
   */
  readonly title = input<string | null>(null);
  readonly subtitle = input<string | null>(null);
  /** Drops the body's horizontal padding, for a tile whose body is a table. */
  readonly flush = input(false);

  /** Zero the content padding entirely — for tiles whose body is a single
   *  `app-stat-card` that carries its own spacing (the KPI row), so the page
   *  no longer reaches in with `::ng-deep`. */
  readonly flushContent = input(false);
  readonly errorMessage = input('errors.generic');
  readonly skeletonRows = input(3);
  readonly skeletonKind = input<'text' | 'table-row'>('text');
  readonly retry = output<void>();
}

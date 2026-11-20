import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

export type StatCardTone = 'neutral' | 'success' | 'warning' | 'danger';

/**
 * Tagus `single-stats-box` KPI tile, extracted from the dashboard so the
 * flat-aggregate finance screens — commission reports, wallet overview, gift
 * card overview, loyalty overview, reconciliation summaries — and the record
 * metrics on detail overviews render one consistent card instead of four
 * near-copies.
 *
 * `value` is projected as a **string**: every finance figure on those screens is
 * either a bcmath money string or an integer count, and neither may be routed
 * through a JS `number` (CLAUDE.md hard rule 6). The caller formats; this
 * component only presents.
 *
 * The tile is not actionable. Counts and money share one figure style (Plex
 * Sans 600, tabular) so a KPI row reads as one line of numbers; mono is for
 * IDs only. `icon` renders as a small tone-tinted badge; `tone` also colours
 * the hint (the delta line) — neutral stays muted.
 *
 * Set `flat` when the card is already inside another card — the dashboard
 * nests one of these per KPI tile — so it drops its own shadow and bottom
 * margin instead of rendering a frame inside a frame. Without it the host has
 * to reach in with `::ng-deep`, which is deprecated and breaks encapsulation.
 */
@Component({
  selector: 'app-stat-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule],
  template: `
    <mat-card
      class="tagus-card app-stat-card"
      [class.mb-25]="!flat()"
      [class.app-stat-card--flat]="flat()"
      [attr.data-tone]="tone()"
    >
      <div class="app-stat-card__head">
        <span class="app-stat-card__label">{{ label() }}</span>
        @if (icon(); as iconClass) {
          <span class="app-stat-card__icon" aria-hidden="true"><i [class]="iconClass"></i></span>
        }
      </div>
      <div class="app-stat-card__value" [class.app-stat-card__value--money]="money()">
        <bdi [attr.dir]="valueDir()"
          >{{ value() }}
          @if (currency() && value() !== '—') {
            <span class="app-money__currency"> {{ currency() }}</span>
          }
        </bdi>
      </div>
      @if (hint()) {
        <span class="app-stat-card__hint"><bdi dir="auto">{{ hint() }}</bdi></span>
      }
      <div class="app-stat-card__action"><ng-content /></div>
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      block-size: 100%;
    }
    .app-stat-card {
      --stat-ink: var(--cj-muted);
      --stat-fill: var(--cj-sunken);
      display: flex !important;
      flex-direction: column;
      gap: var(--cj-space-1);
      block-size: 100%;
      min-block-size: var(--appStatMinHeight);
      padding: var(--cj-space-5) !important;
      container-type: inline-size;
    }
    .app-stat-card[data-tone='success'] {
      --stat-ink: var(--cj-success);
      --stat-fill: var(--cj-success-soft);
    }
    .app-stat-card[data-tone='warning'] {
      --stat-ink: var(--cj-warning);
      --stat-fill: var(--cj-warning-soft);
    }
    .app-stat-card[data-tone='danger'] {
      --stat-ink: var(--cj-danger);
      --stat-fill: var(--cj-danger-soft);
    }
    .app-stat-card__head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--cj-space-2);
    }
    /* Labels wrap as a phrase, never one word per line: the tile keeps a
       sane minimum width in the dashboard grid instead. */
    .app-stat-card__label {
      color: var(--cj-muted);
      font-size: var(--cj-text-sm);
      line-height: var(--cj-leading-snug);
      overflow-wrap: normal;
      text-wrap: balance;
    }
    .app-stat-card__icon {
      display: grid;
      place-items: center;
      flex: none;
      inline-size: var(--cj-avatar-sm);
      block-size: var(--cj-avatar-sm);
      border-radius: var(--cj-radius-sm);
      background: var(--stat-fill);
      color: var(--stat-ink);
      font-size: var(--cj-text-lg);
    }
    .app-stat-card__value {
      margin-block-start: var(--cj-space-1);
      color: var(--cj-ink);
      font-family: var(--cj-font-sans);
      /* One line, scaled to the tile: a long money figure shrinks toward
         20px rather than splitting digits across lines. */
      font-size: clamp(var(--cj-text-xl), 13cqi, var(--cj-text-3xl));
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      white-space: nowrap;
    }
    .app-stat-card__value--money .app-money__currency {
      color: var(--cj-muted);
      font-size: var(--cj-text-sm);
      font-weight: 500;
    }
    .app-stat-card__hint {
      color: var(--stat-ink);
      font-size: var(--cj-text-xs);
      font-weight: 500;
      line-height: var(--cj-leading-normal);
    }
    .app-stat-card[data-tone='neutral'] .app-stat-card__hint {
      color: var(--cj-muted);
      font-weight: 400;
    }
    .app-stat-card__action {
      margin-block-start: auto;
      padding-block-start: var(--cj-space-3);
    }
    .app-stat-card--flat {
      min-block-size: 0;
      box-shadow: none;
      border: 0 !important;
      margin: 0;
    }
  `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly money = input(false, { transform: booleanAttribute });
  readonly currency = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly icon = input<string | null>(null);
  readonly tone = input<StatCardTone>('neutral');
  /**
   * Drop the card frame and the bottom margin for a tile that is already
   * inside a card (the dashboard nests one per KPI tile). Keeps the host from
   * having to `::ng-deep` into this component to undo its own chrome.
   */
  readonly flat = input(false, { transform: booleanAttribute });
  /**
   * Digits, signs and currency affixes read left-to-right even in Arabic, so a
   * numeric tile isolates as `ltr`; a textual one (a timestamp label, a status
   * word) stays `auto`.
   */
  readonly valueDir = input<'ltr' | 'auto'>('ltr');
}

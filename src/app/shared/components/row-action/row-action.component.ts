import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

/**
 * One action inside a table's Actions column. Every list renders its row
 * actions through this component so the whole dashboard has a single
 * look (icon + label, amber text link) instead of per-feature markup.
 *
 * Navigation mode: bind `link` (routerLink value — string or array).
 * Button mode: omit `link` and listen to `clicked` (e.g. "mark as read");
 * `disabled` then applies to the button.
 *
 * `label` is an already-translated string — callers resolve their own key so
 * feature copy (with interpolation params) stays where it is today.
 */
@Component({
  selector: 'app-row-action',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, RouterLink],
  template: `
    @if (link(); as target) {
      <a
        mat-button
        class="row-action"
        [routerLink]="target"
        [attr.data-testid]="testId() || null"
        [attr.aria-label]="ariaLabel() || null"
      >
        <i [class]="icon()" aria-hidden="true"></i>
        <span class="row-action__label">{{ label() }}</span>
      </a>
    } @else {
      <button
        mat-button
        class="row-action"
        type="button"
        [disabled]="disabled()"
        [attr.data-testid]="testId() || null"
        [attr.aria-label]="ariaLabel() || null"
        (click)="clicked.emit()"
      >
        <i [class]="icon()" aria-hidden="true"></i>
        <span class="row-action__label">{{ label() }}</span>
      </button>
    }
  `,
  styles: `
    .row-action {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding-inline: 10px;

      i {
        font-size: 1rem;
        line-height: 1;
      }

      .row-action__label {
        white-space: nowrap;
      }
    }

    @media (pointer: coarse), (max-width: 575px) {
      .row-action {
        min-inline-size: var(--appTouchTarget);
        min-block-size: var(--appTouchTarget);
      }
    }
  `,
})
export class RowActionComponent {
  /** routerLink value; omit to render a plain action button. */
  readonly link = input<string | readonly unknown[] | undefined>(undefined);
  /** Already-translated label. */
  readonly label = input.required<string>();
  readonly icon = input('ri-eye-line');
  readonly testId = input<string | null>(null);
  /** Screen-reader-only context beyond the visible label (e.g. a record number). */
  readonly ariaLabel = input<string | null>(null);
  readonly disabled = input(false);
  readonly clicked = output<void>();
}

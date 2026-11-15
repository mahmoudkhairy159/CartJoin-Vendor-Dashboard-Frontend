import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Quiet semantic status: positive, negative, attention, or neutral.
 * Legacy variant names remain aliases so existing consumers keep compiling. */
export type StatusChipVariant =
  'success' | 'danger' | 'neutral' | 'warning' | 'muted' | 'info' | 'progress' | 'caution';

/**
 * Renders a list/detail status as a Tagus `.badge`. The variant defaults to a
 * boolean-ish derivation (`1` → success, `0` → danger, any other enum value →
 * neutral) and can be pinned explicitly via `variant` when the value's
 * polarity differs (e.g. `blocked = 1`) or when a workflow enum needs the
 * warning/muted tones. `outline` swaps the tinted fill for a bordered chip —
 * the treatment for scope markers ("All tenants") that describe the list
 * rather than a record.
 */
@Component({
  selector: 'app-status-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': '"app-status-chip app-status-chip--" + resolvedVariant()',
    '[class.app-status-chip--outline]': 'outline()',
  },
  template: `<span
    class="badge"
    [class.delivered]="badgeClass() === 'delivered'"
    [class.outOfStock]="badgeClass() === 'outOfStock'"
  >
    @if (icon(); as iconClass) {
      <i [class]="iconClass" aria-hidden="true"></i>
    }
    <span class="app-status-chip__label">{{ label() }}</span>
  </span>`,
  styles: `
    :host {
      display: inline-flex;
      max-width: 100%;
      vertical-align: middle;
    }

    /* Tagus table-cell badge (styles.scss .tagus-mat-table … .badge), applied
       here so the chip renders identically outside table cells. */
    .badge {
      display: inline-flex;
      align-items: center;
      gap: var(--appSpace2);
      max-width: 100%;
      padding: var(--appSpace1) var(--appSpace2);
      border: var(--appHairlineWidth) solid transparent;
      border-radius: var(--appRadiusBadge);
      background: transparent;
      color: var(--appNeutralColor);
      font-size: var(--appTextSmall);
      font-weight: 500;
      line-height: 1.35;
      white-space: nowrap;
    }

    .badge::before {
      content: '';
      inline-size: var(--appSpace1);
      block-size: var(--appSpace1);
      border-radius: 50%;
      background: currentColor;
      flex: none;
    }
    .badge:has(i)::before {
      display: none;
    }
    .badge i {
      font-size: var(--appTextSmall);
      line-height: 1;
    }

    .app-status-chip__label {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    :host(.app-status-chip--success) .badge {
      background: transparent;
      color: var(--appPositiveColor);
    }

    :host(.app-status-chip--danger) .badge {
      background: transparent;
      color: var(--appNegativeColor);
    }

    :host(.app-status-chip--warning) .badge {
      background: transparent;
      color: var(--appWarningColor);
    }

    :host(.app-status-chip--muted) .badge {
      background: transparent;
      color: var(--appMutedColor);
    }

    :host(.app-status-chip--info) .badge {
      background: transparent;
      color: var(--appInfoColor);
    }

    :host(.app-status-chip--progress) .badge {
      background: transparent;
      color: var(--appProgressColor);
    }

    :host(.app-status-chip--caution) .badge {
      background: transparent;
      color: var(--appCautionColor);
    }

    :host(.app-status-chip--outline) .badge {
      background: transparent;
      border-color: currentColor;
    }
  `,
})
export class StatusChipComponent {
  readonly value = input.required<string | number>();
  readonly labelMap = input<Readonly<Record<string | number, string>>>({});
  readonly variant = input<StatusChipVariant | null>(null);
  /** Optional Remix Icon class rendered before the label. */
  readonly icon = input<string | null>(null);
  /** Bordered, unfilled chip for scope/meta markers rather than record states. */
  readonly outline = input(false);

  readonly resolvedVariant = computed<StatusChipVariant>(
    () => this.variant() ?? derivedVariant(this.value()),
  );

  /** Kept for existing consumers/tests that asserted the Tagus class names. */
  readonly badgeClass = computed<'delivered' | 'outOfStock' | null>(() => {
    switch (this.resolvedVariant()) {
      case 'success':
        return 'delivered';
      case 'danger':
        return 'outOfStock';
      default:
        return null;
    }
  });

  label(): string {
    return this.labelMap()[this.value()] ?? String(this.value());
  }
}

function derivedVariant(value: string | number): StatusChipVariant {
  if (value === 1) {
    return 'success';
  }
  if (value === 0) {
    return 'danger';
  }
  return 'neutral';
}

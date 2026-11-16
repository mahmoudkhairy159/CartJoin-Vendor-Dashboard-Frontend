import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { EnumName, enumColor, VARIANT_COLORS } from './enum-colors';

/** Non-enum metadata aliases retained for existing consumers. */
export type StatusChipVariant =
  'success' | 'danger' | 'neutral' | 'warning' | 'muted' | 'info' | 'progress' | 'caution';

/** Enum chips use one locale-independent mapping and the same tinted treatment. */
@Component({
  selector: 'app-status-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': '"app-status-chip app-status-chip--" + (enumName() ? color() : resolvedVariant())',
    '[class.app-status-chip--outline]': 'outline()',
    '[style.--chip-ink]': 'ink()',
  },
  template: `<span
    class="app-status-chip__badge"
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

    /* Tagus table-cell badge (styles.scss .tagus-mat-table … .app-status-chip__badge), applied
       here so the chip renders identically outside table cells. */
    .app-status-chip__badge {
      display: inline-flex;
      align-items: center;
      gap: var(--appSpace2);
      max-width: 100%;
      padding: var(--appSpace1) var(--appSpace2);
      border: var(--appHairlineWidth) solid transparent;
      border-radius: var(--appRadiusBadge);
      background: color-mix(in srgb, var(--chip-ink) 11%, transparent);
      color: var(--chip-ink);
      font-size: var(--appTextMeta);
      font-weight: 500;
      line-height: 1.35;
      white-space: nowrap;
    }

    .app-status-chip__badge::before {
      content: '';
      inline-size: var(--appSpace1);
      block-size: var(--appSpace1);
      border-radius: 50%;
      background: currentColor;
      flex: none;
    }
    .app-status-chip__badge:has(i)::before {
      display: none;
    }
    .app-status-chip__badge i {
      font-size: var(--appTextMeta);
      line-height: 1;
    }

    .app-status-chip__label {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    :host(.app-status-chip--outline) .app-status-chip__badge {
      background: transparent;
      border-color: currentColor;
    }
  `,
})
export class StatusChipComponent {
  readonly enumName = input<EnumName | null>(null);
  readonly displayLabel = input<string | null>(null);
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

  readonly color = computed(() => {
    const name = this.enumName();
    return name ? enumColor(name, this.value()) : VARIANT_COLORS[this.resolvedVariant()];
  });
  readonly ink = computed(
    () => `var(--appEnum${this.color().charAt(0).toUpperCase()}${this.color().slice(1)})`,
  );

  /** Kept for existing consumers/tests that asserted the Tagus class names. */
  readonly badgeClass = computed<'delivered' | 'outOfStock' | null>(() => {
    if (this.enumName()) return null;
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
    return this.displayLabel() ?? this.labelMap()[this.value()] ?? String(this.value());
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

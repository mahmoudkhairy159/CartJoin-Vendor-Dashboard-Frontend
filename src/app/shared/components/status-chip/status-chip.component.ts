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
    '[style.--chip-fill]': 'fill()',
  },
  template: `<span
    class="app-status-chip__badge"
    [class.delivered]="badgeClass() === 'delivered'"
    [class.outOfStock]="badgeClass() === 'outOfStock'"
  >
    @if (icon(); as iconClass) {
      <i [class]="iconClass" aria-hidden="true"></i>
    }
    <span class="app-status-chip__label" [attr.title]="label()">{{ label() }}</span>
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
      gap: 6px;
      max-width: 100%;
      min-block-size: 24px;
      padding-inline: 9px;
      border: var(--appHairlineWidth) solid transparent;
      border-radius: var(--cj-radius-full);
      background: var(--chip-fill);
      color: var(--chip-ink);
      font-size: var(--cj-text-xs);
      font-weight: 500;
      line-height: 1.35;
      white-space: nowrap;
    }

    .app-status-chip__badge::before {
      content: '';
      inline-size: 6px;
      block-size: 6px;
      border-radius: var(--cj-radius-full);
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
  /** Strong text on its own soft fill (≥ 6.5:1 in both themes per DESIGN.md §2). */
  readonly ink = computed(() =>
    this.color() === 'neutral' ? 'var(--cj-text)' : `var(--cj-${this.color()})`,
  );
  readonly fill = computed(() =>
    this.color() === 'neutral' ? 'var(--cj-sunken)' : `var(--cj-${this.color()}-soft)`,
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
    return this.displayLabel() ?? this.labelMap()[this.value()] ?? humanize(this.value());
  }
}

/**
 * A status the catalogue does not know yet (a newer backend) still reads as
 * words, not a machine key: `awaiting_pickup` → "Awaiting pickup".
 */
function humanize(value: string | number): string {
  const text = String(value).replace(/[_-]+/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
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

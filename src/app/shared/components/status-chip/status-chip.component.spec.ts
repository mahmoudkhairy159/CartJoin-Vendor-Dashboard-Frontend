import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StatusChipComponent, StatusChipVariant } from './status-chip.component';
import { ENUM_COLORS, ENUM_DEFINITIONS, ENUM_PALETTE, enumColor } from './enum-colors';

describe('StatusChipComponent', () => {
  let fixture: ComponentFixture<StatusChipComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StatusChipComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(StatusChipComponent);
  });

  function render(inputs: Record<string, unknown>): HTMLElement {
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('maps every registered enum value onto one of the five semantic tones', () => {
    for (const [name, definition] of Object.entries(ENUM_DEFINITIONS)) {
      const colors = Object.values(ENUM_COLORS[name as keyof typeof ENUM_COLORS]);
      expect(colors).toHaveLength(new Set(Object.values(definition).map(String)).size);
      expect(colors.every((color) => ENUM_PALETTE.includes(color)), name).toBe(true);
    }
  });

  it('keeps one meaning per tone and renders unmapped values neutral', () => {
    expect(enumColor('ProductStatus', 2)).toBe('success');
    expect(enumColor('ProductStatus', 1)).toBe('neutral');
    expect(enumColor('ProductStatus', 3)).toBe('neutral');
    expect(enumColor('ProductStatus', 5)).toBe('warning');
    expect(enumColor('OrderStatus', 'pending')).toBe('warning');
    expect(enumColor('OrderStatus', 'shipped')).toBe('info');
    expect(enumColor('OrderStatus', 'delivered')).toBe('success');
    expect(enumColor('OrderStatus', 'cancelled')).toBe('danger');
    expect(enumColor('Boolean', 0)).toBe('neutral');
    expect(enumColor('InviteStatus', 'expired')).toBe('neutral');
    expect(enumColor('TenantVendorStatus', 'approved')).toBe(enumColor('TenantVendorStatus', 2));
  });

  it('keeps enum color unchanged across translated labels and legacy variant overrides', () => {
    const host = render({
      enumName: 'ProductStatus',
      value: 2,
      labelMap: { 2: 'Active' },
      variant: 'danger',
    });
    const ink = host.style.getPropertyValue('--chip-ink');
    fixture.componentRef.setInput('labelMap', { 2: '\u0646\u0634\u0637' });
    fixture.detectChanges();
    expect(host.style.getPropertyValue('--chip-ink')).toBe(ink);
    expect(host.classList).toContain('app-status-chip--success');
    expect(host.textContent).toContain('\u0646\u0634\u0637');
  });

  it('derives success/danger/neutral from a boolean-ish value', () => {
    expect(render({ value: 1 }).classList).toContain('app-status-chip--success');

    fixture = TestBed.createComponent(StatusChipComponent);
    expect(render({ value: 0 }).classList).toContain('app-status-chip--danger');

    fixture = TestBed.createComponent(StatusChipComponent);
    expect(render({ value: 'shipped' }).classList).toContain('app-status-chip--neutral');
  });

  /**
   * The three lifecycle tones are the reason a workflow enum (order, shipment,
   * return, payout) no longer collapses into a single neutral hue.
   */
  it.each<StatusChipVariant>(['info', 'progress', 'caution'])(
    'pins the %s tone on the host when requested',
    (variant) => {
      const host = render({ value: 'stage', variant });

      expect(host.classList).toContain(`app-status-chip--${variant}`);
      // The modifier class is kept; the ink collapses onto the semantic tones.
      expect(host.querySelector('.app-status-chip__badge')!.classList).not.toContain('delivered');
      expect(host.querySelector('.app-status-chip__badge')!.classList).not.toContain('outOfStock');
    },
  );

  it('keeps the Tagus badge class names for the success/danger pair', () => {
    expect(render({ value: 1 }).querySelector('.app-status-chip__badge')!.classList).toContain(
      'delivered',
    );

    fixture = TestBed.createComponent(StatusChipComponent);
    expect(render({ value: 0 }).querySelector('.app-status-chip__badge')!.classList).toContain(
      'outOfStock',
    );
  });

  it('labels the chip from the map and falls back to the raw value', () => {
    const host = render({ value: 3, labelMap: { 3: 'Shipped' } });
    expect(host.textContent).toContain('Shipped');

    fixture = TestBed.createComponent(StatusChipComponent);
    expect(render({ value: 7 }).textContent).toContain('7');

    fixture = TestBed.createComponent(StatusChipComponent);
    expect(render({ value: 'awaiting_pickup' }).textContent).toContain('Awaiting pickup');
  });

  it('marks the optional leading icon decorative', () => {
    const icon = render({ value: 1, icon: 'ri-truck-line' }).querySelector('i');

    expect(icon!.getAttribute('aria-hidden')).toBe('true');
    expect(icon!.className).toContain('ri-truck-line');
  });
});

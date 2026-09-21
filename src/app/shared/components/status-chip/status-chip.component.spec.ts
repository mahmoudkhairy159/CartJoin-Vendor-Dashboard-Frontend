import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StatusChipComponent, StatusChipVariant } from './status-chip.component';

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
      // They are their own hues, not aliases of the boolean pair.
      expect(host.querySelector('.badge')!.classList).not.toContain('delivered');
      expect(host.querySelector('.badge')!.classList).not.toContain('outOfStock');
    },
  );

  it('keeps the Tagus badge class names for the success/danger pair', () => {
    expect(render({ value: 1 }).querySelector('.badge')!.classList).toContain('delivered');

    fixture = TestBed.createComponent(StatusChipComponent);
    expect(render({ value: 0 }).querySelector('.badge')!.classList).toContain('outOfStock');
  });

  it('labels the chip from the map and falls back to the raw value', () => {
    const host = render({ value: 3, labelMap: { 3: 'Shipped' } });
    expect(host.textContent).toContain('Shipped');

    fixture = TestBed.createComponent(StatusChipComponent);
    expect(render({ value: 7 }).textContent).toContain('7');
  });

  it('marks the optional leading icon decorative', () => {
    const icon = render({ value: 1, icon: 'ri-truck-line' }).querySelector('i');

    expect(icon!.getAttribute('aria-hidden')).toBe('true');
    expect(icon!.className).toContain('ri-truck-line');
  });
});

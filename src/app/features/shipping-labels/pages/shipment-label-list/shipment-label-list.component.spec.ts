import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingLabelsApiService } from '../../services/shipping-labels-api.service';
import { ShipmentLabelListComponent } from './shipment-label-list.component';

/** Mirrors the real call site: an embedded section on shipment-detail. */
@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ShipmentLabelListComponent],
  template: `<app-shipment-label-list [shipmentId]="shipmentId()" />`,
})
class HostComponent {
  readonly shipmentId = signal(41);
}

describe('ShipmentLabelListComponent', () => {
  const api = { list: vi.fn() };

  const build = async (): Promise<ComponentFixture<HostComponent>> => {
    api.list.mockReset();
    api.list.mockReturnValue(of([]));
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [HostComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ShippingLabelsApiService, useValue: api },
        ],
      })
      .compileComponents();
    signInAsOwner();
    return TestBed.createComponent(HostComponent);
  };

  // The load used to run from the constructor, where a REQUIRED signal input
  // is not bound yet — reading it there throws NG0950.
  it('reads the required shipmentId input only once it is bound', async () => {
    const fixture = await build();

    expect(() => fixture.detectChanges()).not.toThrow();
    await fixture.whenStable();

    expect(api.list).toHaveBeenCalledWith(41);
  });

  it('renders the label rows it loaded', async () => {
    const fixture = await build();
    api.list.mockReturnValue(
      of([
        {
          id: 3,
          provider_id: 1,
          provider: { id: 1, name: 'Aramex' },
          tracking_number: 'TRK-1',
          label_url: null,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]),
    );

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Aramex');
  });

  // The set belongs to one shipment and is never narrowed, so an empty
  // response is always the true-empty state.
  it('shows the true-empty state and never the filtered-empty one', async () => {
    const fixture = await build();

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('[data-testid="shipment-labels-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="shipment-labels-filtered-empty"]')).toBeNull();
  });

  it('renders the error state when the labels call fails', async () => {
    const fixture = await build();
    api.list.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('errors.server');
  });
});

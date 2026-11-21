import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ShipmentStatus } from '@domain/enums/shipment-status';
import { Shipment } from '../../models/shipment.model';
import { ShippingLabelsApiService } from '../../../shipping-labels/services/shipping-labels-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingApiService } from '../../services/shipping-api.service';
import { ShipmentDetailComponent } from './shipment-detail.component';

describe('ShipmentDetailComponent', () => {
  const api = { show: vi.fn(), addTracking: vi.fn(), addEvent: vi.fn() };
  const labelsApi = { list: vi.fn() };

  const shipment = (overrides: Partial<Shipment> = {}): Shipment => ({
    id: 6,
    order_id: 3,
    status: ShipmentStatus.DELIVERED,
    verified_status: ShipmentStatus.DELIVERED,
    status_label: 'Delivered',
    carrier: 'Aramex',
    tracking_number: 'TRK-1',
    tracking_url: null,
    shipping_method_id: null,
    shipped_at: null,
    delivered_at: null,
    events: [
      {
        id: 71,
        shipment_id: 6,
        tenant_id: 1,
        status: ShipmentStatus.DELIVERED,
        status_label: 'Delivered',
        description: null,
        location: 'Cairo',
        occurred_at: '2026-01-04T00:00:00+00:00',
        created_at: '2026-01-04T00:00:00+00:00',
      },
    ],
    created_at: '2026-01-02T00:00:00+00:00',
    updated_at: '2026-01-02T00:00:00+00:00',
    ...overrides,
  });

  const build = async (): Promise<ComponentFixture<ShipmentDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ShipmentDetailComponent],
        providers: [
          provideRouter([{ path: 'shipping', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ShippingApiService, useValue: api },
          { provide: ShippingLabelsApiService, useValue: labelsApi },
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '6' })) } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(ShipmentDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.show.mockReset();
    api.addTracking.mockReset();
    api.addEvent.mockReset();
    labelsApi.list.mockReset();
    labelsApi.list.mockReturnValue(of([]));
    api.show.mockReturnValue(of(shipment()));
  });

  // A9: the form-level summaries used the FIELD error class, so a whole-form
  // failure rendered at field-error size with no banner treatment.
  it('renders the tracking form s failure as an app-alert', async () => {
    const fixture = await build();
    api.addTracking.mockReturnValue(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );

    fixture.componentInstance.submitTracking();
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('[data-testid="tracking-form__summary"]');
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
    expect(summary?.textContent).toContain('errors.server');
  });

  it('renders the event form s failure as an app-alert', async () => {
    const fixture = await build();
    fixture.componentInstance.eventForm.controls.status.setValue(ShipmentStatus.DELIVERED);
    api.addEvent.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    fixture.componentInstance.submitEvent();
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('[data-testid="event-form__summary"]');
    expect(summary?.tagName.toLowerCase()).toBe('app-alert');
  });

  // `status` is `required` server-side, so the old "leave status unchanged"
  // option submitted a request that could only ever come back 422.
  it('requires a status and never submits the event without one', async () => {
    const fixture = await build();

    fixture.componentInstance.submitEvent();
    fixture.detectChanges();

    expect(api.addEvent).not.toHaveBeenCalled();
    expect(
      fixture.nativeElement.querySelector('[data-testid="event-form__summary"]'),
    ).not.toBeNull();
  });

  // fieldError() is typed to the tracking form, so the event form previously
  // had no way to surface a field-level message at all.
  it('lands a 422 on the event form s own controls', async () => {
    const fixture = await build();
    const component = fixture.componentInstance;
    component.eventForm.controls.status.setValue(ShipmentStatus.DELIVERED);
    api.addEvent.mockReturnValue(
      throwError(() => ({
        statusCode: 422,
        message: 'validation.summary',
        errors: { location: ['Location is too long.'] },
      })),
    );

    component.submitEvent();
    fixture.detectChanges();

    expect(component.eventFieldError('location')).toBe('Location is too long.');
  });

  // The tracking form hand-rolled its submit and only ever banner-ed a
  // failure, so a 422 on one of the three fields left all three looking fine.
  it('lands a 422 on the tracking field it belongs to', async () => {
    const fixture = await build();
    const component = fixture.componentInstance;
    api.addTracking.mockReturnValue(
      throwError(() => ({
        statusCode: 422,
        message: 'validation.summary',
        errors: { carrier: ['Carrier is too long.'] },
      })),
    );

    component.submitTracking();
    fixture.detectChanges();

    expect(component.fieldError('carrier')).toBe('Carrier is too long.');
    const error = fixture.nativeElement.querySelector('#tracking-carrier-error');
    expect(error?.getAttribute('role')).toBe('alert');
    expect(
      fixture.nativeElement.querySelector('#tracking-carrier')?.getAttribute('aria-describedby'),
    ).toContain('tracking-carrier-error');
  });

  // The timeline's status is the same enum the header chip renders.
  it('renders the timeline status as a status chip', async () => {
    const fixture = await build();
    const entry = fixture.nativeElement.querySelector('[data-testid="shipment-event-71"]');

    expect(entry?.querySelector('app-status-chip')).not.toBeNull();
  });
});

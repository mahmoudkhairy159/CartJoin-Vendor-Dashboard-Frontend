import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ReturnStatus } from '@domain/enums/return-status';
import { OrderReturn, ReturnItem } from '../../models/return.model';
import { signInAsOwner, signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReturnsApiService } from '../../services/returns-api.service';
import { ReturnDetailComponent } from './return-detail.component';

describe('ReturnDetailComponent', () => {
  const api = { show: vi.fn(), inspect: vi.fn() };

  const item = (overrides: Partial<ReturnItem> = {}): ReturnItem => ({
    id: 21,
    order_item_id: 88,
    // The `order_items` snapshot the vendor resource now carries.
    product_id: 501,
    product_name: 'Cedar Desk',
    variant_name: 'Walnut',
    sku: 'CD-501-W',
    variant_id: null,
    quantity_requested: 3,
    quantity_received: null,
    condition: null,
    condition_label: null,
    restock: null,
    vendor_recommendation: null,
    vendor_recommendation_label: null,
    inspection_notes: null,
    inspected_at: null,
    restocked_at: null,
    ...overrides,
  });

  const orderReturn = (overrides: Partial<OrderReturn> = {}): OrderReturn => ({
    id: 9,
    tenant_id: 1,
    order_id: 3,
    order: { id: 3, order_number: 'ORD-3' },
    return_number: 'RET-9',
    status: ReturnStatus.RECEIVED,
    status_label: 'Received',
    approved_at: null,
    received_at: null,
    items: [item()],
    created_at: '2026-01-02T00:00:00+00:00',
    updated_at: '2026-01-02T00:00:00+00:00',
    ...overrides,
  });

  const build = async (
    signIn: () => void = signInAsOwner,
  ): Promise<ComponentFixture<ReturnDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ReturnDetailComponent],
        providers: [
          provideRouter([
            { path: 'returns', children: [] },
            { path: 'orders/:id', children: [] },
          ]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ReturnsApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '9' })) } },
        ],
      })
      .compileComponents();

    signIn();
    const fixture = TestBed.createComponent(ReturnDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.show.mockReset();
    api.inspect.mockReset();
    api.show.mockReturnValue(of(orderReturn()));
  });

  // A6: both hand-rolled tables are gone. The 6-column inspection grid in
  // particular used to overflow on mobile with no scroll container at all.
  it('renders the inspection grid through app-data-table, with no raw table left', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelector('table.return-detail__table')).toBeNull();
    expect(host.querySelector('[data-testid="return-item-21-condition"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="return-item-21-notes"]')).not.toBeNull();
  });

  // The controls bind their row's own FormGroup directly: a `formGroupName`
  // would resolve to the outer form, not to the per-line group.
  it('binds each grid row to its own line s form group', async () => {
    const fixture = await build();
    const notes = fixture.nativeElement.querySelector(
      '[data-testid="return-item-21-notes"]',
    ) as HTMLInputElement;

    notes.value = 'Scuffed corner';
    notes.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.componentInstance.itemForms.at(0).controls.inspection_notes.value).toBe(
      'Scuffed corner',
    );
  });

  // Each mat-select sits in a grid cell whose only context is a column header,
  // and a header is not an accessible name.
  it('gives every per-line control an accessible name', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    for (const testId of [
      'return-item-21-condition',
      'return-item-21-restock',
      'return-item-21-recommendation',
      'return-item-21-notes',
    ]) {
      const control = host.querySelector(`[data-testid="${testId}"]`);
      expect(control?.getAttribute('aria-label')).toBe('returns.inspect.fields.lineFieldLabel');
    }
  });

  it('renders the read-only line table for a vendor without returns.inspect', async () => {
    const fixture = await build(() => signInWith(['returns.show' as PermissionKey]));
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table table')?.getAttribute('aria-label')).toBe(
      'returns.detail.items',
    );
    expect(host.querySelector('[data-testid="return-item-21-condition"]')).toBeNull();
  });

  // R1: every line used to read "Order item #88" — the resource carried no
  // product identity at all on this guard.
  it('names the product on each line and links it to the product page', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    const line = host.querySelector('[data-testid="return-item-21"]');
    expect(line?.textContent).toContain('Cedar Desk');
    expect(line?.textContent).toContain('Walnut');
    expect(line?.querySelector('app-entity-link')).not.toBeNull();
    expect(host.querySelector('[data-testid="return-item-sku-21"]')?.textContent).toContain(
      'CD-501-W',
    );
  });

  // The snapshot is nullable: an order line that no longer resolves must fall
  // back to the id rather than rendering an empty cell.
  it('falls back to the order-line id when the product snapshot is absent', async () => {
    api.show.mockReturnValue(
      of(
        orderReturn({
          items: [item({ product_id: null, product_name: null, variant_name: null, sku: null })],
        }),
      ),
    );
    const fixture = await build();

    expect(fixture.componentInstance.itemLabel(item({ product_name: null }))).toBe(
      'returns.detail.itemLabel',
    );
    expect(fixture.nativeElement.querySelector('[data-testid="return-item-sku-21"]')).toBeNull();
  });

  // R2: the header and the order fact both used to read "#3".
  it('shows the order number rather than the bare order id', async () => {
    const fixture = await build();

    expect(fixture.componentInstance.orderLabel()).toBe('ORD-3');
    expect(fixture.componentInstance.orderSubtitle()).toBe('returns.detail.orderSubtitleNamed');
  });

  // The `order` embed is whenLoaded-gated, so absence is a real state.
  it('falls back to #id in the subtitle when the order embed is absent', async () => {
    api.show.mockReturnValue(of(orderReturn({ order: null })));
    const fixture = await build();

    expect(fixture.componentInstance.orderLabel()).toBe('#3');
    expect(fixture.componentInstance.orderSubtitle()).toBe('returns.detail.orderSubtitle');
  });

  // The submit used to hand `onError: () => false` to confirm.run, so a failed
  // inspection left nothing on screen once the toast had gone.
  it('renders a form-level alert when the inspection fails client-side', async () => {
    const fixture = await build();
    const component = fixture.componentInstance;

    component.itemForms.at(0).controls.inspection_notes.setValue('x'.repeat(2001));
    component.submitInspection();
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector(
      '[data-testid="return-inspect-form__summary"]',
    ) as HTMLElement | null;
    expect(alert).not.toBeNull();
    expect(alert?.tagName.toLowerCase()).toBe('app-alert');
  });

  // A rejected field used to be readable only in the banner, which cannot say
  // WHICH of a dozen lines the backend refused.
  it('renders a per-line field error the row s control points at', async () => {
    const fixture = await build();
    const component = fixture.componentInstance;

    component.itemForms.at(0).controls.inspection_notes.setValue('x'.repeat(2001));
    component.submitInspection();
    fixture.detectChanges();

    const error = fixture.nativeElement.querySelector(
      '#return-item-21-inspection_notes-error',
    ) as HTMLElement | null;
    expect(error).not.toBeNull();
    expect(error?.getAttribute('role')).toBe('alert');

    const notes = fixture.nativeElement.querySelector('[data-testid="return-item-21-notes"]');
    expect(notes?.getAttribute('aria-describedby')).toContain(
      'return-item-21-inspection_notes-error',
    );
  });
});

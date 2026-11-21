import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';

import { WorkspaceStore } from '@core/auth/workspace.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnStatus } from '@domain/enums/return-status';
import { InspectReturnItemPayload, OrderReturn, ReturnItem } from '../../models/return.model';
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
    // The inspection window: PENDING or APPROVED only. Defaults to PENDING so
    // the editable form renders.
    status: ReturnStatus.PENDING,
    status_label: 'Pending',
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
    const workspace = TestBed.inject(WorkspaceStore);
    workspace.setWorkspaces([
      { tenantId: 1, name: 'Workspace One' },
      { tenantId: 2, name: 'Workspace Two' },
    ]);
    workspace.selectWorkspace(1);
    const fixture = TestBed.createComponent(ReturnDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  /** Confirms the app's generic confirm dialog, which renders in the overlay. */
  const confirmDialog = (): void => {
    const button = document.body.querySelector<HTMLElement>(
      '.cdk-overlay-container .mat-mdc-dialog-actions button.tagus',
    );
    expect(button).not.toBeNull();
    button!.click();
  };

  /** The open confirm dialog, scoped to the CDK overlay. */
  const openConfirmDialog = (): Element | null =>
    document.body.querySelector('.cdk-overlay-container .mat-mdc-dialog-actions');

  beforeEach(() => {
    api.show.mockReset();
    api.inspect.mockReset();
    api.show.mockReturnValue(of(orderReturn()));
  });

  it('groups the inspection controls under each line rather than a wide editable table', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('form app-data-table')).toBeNull();
    expect(host.querySelector('fieldset legend')?.textContent).toContain('Cedar Desk');
    expect(host.querySelectorAll('fieldset mat-select')).toHaveLength(3);
    expect(host.querySelector('[data-testid="return-item-21-condition"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="return-item-21-notes"]')).not.toBeNull();
  });

  // The controls bind their row's own FormGroup directly: a `formGroupName`
  // would resolve to the outer form, not to the per-line group.
  it('binds each inspection group to its own line form group', async () => {
    const fixture = await build();
    const notes = fixture.nativeElement.querySelector(
      '[data-testid="return-item-21-notes"]',
    ) as HTMLTextAreaElement;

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

  it('links the replacement only for a role with order read access', async () => {
    api.show.mockReturnValue(
      of(orderReturn({ replacement_order: { id: 57, order_number: 'REPL-57' } })),
    );
    const fixture = await build(() => signInWith(['returns.show', 'orders.show']));
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="return-replacement"] a')?.getAttribute('href')).toBe(
      '/orders/57',
    );
  });

  it('keeps a replacement reference as text when order read access is missing', async () => {
    api.show.mockReturnValue(
      of(orderReturn({ replacement_order: { id: 57, order_number: 'REPL-57' } })),
    );
    const fixture = await build(() => signInWith(['returns.show']));
    const reference = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="return-replacement"]',
    );

    expect(reference?.textContent).toContain('REPL-57');
    expect(reference?.querySelector('a')).toBeNull();
  });

  it('removes the prior replacement as soon as the selected workspace changes', async () => {
    const secondResponse = new Subject<OrderReturn>();
    api.show
      .mockReturnValueOnce(
        of(orderReturn({ replacement_order: { id: 57, order_number: 'REPL-57' } })),
      )
      .mockReturnValueOnce(secondResponse);
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('[data-testid="return-replacement"]')).not.toBeNull();

    TestBed.inject(WorkspaceStore).selectWorkspace(2);
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="return-replacement"]')).toBeNull();

    secondResponse.next(
      orderReturn({
        tenant_id: 2,
        replacement_order: { id: 75, order_number: 'REPL-75' },
      }),
    );
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="return-replacement"] a')?.getAttribute('href')).toBe(
      '/orders/75',
    );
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

  // Audit #2: the backend accepts inspections only on PENDING/APPROVED
  // returns — every other status renders the read-only line table, not a
  // form that can only end in a 422.
  it('shows the inspect form only for PENDING or APPROVED returns', async () => {
    for (const status of [ReturnStatus.PENDING, ReturnStatus.APPROVED]) {
      api.show.mockReturnValue(of(orderReturn({ status })));
      const fixture = await build();
      expect(
        fixture.nativeElement.querySelector('[data-testid="return-item-21-condition"]'),
        `status ${status}`,
      ).not.toBeNull();
    }

    for (const status of [
      ReturnStatus.RECEIVED,
      ReturnStatus.RESTOCKED,
      ReturnStatus.REFUNDED,
      ReturnStatus.REJECTED,
      ReturnStatus.CANCELLED,
      ReturnStatus.EXPIRED,
      ReturnStatus.EXCHANGED,
    ]) {
      api.show.mockReturnValue(of(orderReturn({ status })));
      const fixture = await build();
      expect(
        fixture.nativeElement.querySelector('[data-testid="return-item-21-condition"]'),
        `status ${status}`,
      ).toBeNull();
      // Read-only facts stay visible for closed statuses.
      expect(fixture.nativeElement.querySelector('app-data-table table')).not.toBeNull();
    }
  });

  // Audit #1: untouched lines used to be sent with `restock: null`, which the
  // backend coerced to `restock=false` and stamped `inspected_at` on. Only
  // lines the vendor actually touched may be sent, and unset fields are
  // omitted rather than nulled.
  it('sends only the changed lines and omits unset fields', async () => {
    api.show.mockReturnValue(
      of(
        orderReturn({
          items: [
            item({ id: 21 }),
            item({ id: 22, product_name: 'Oak Chair' }),
            item({
              id: 23,
              product_name: 'Pine Shelf',
              condition: ReturnItemCondition.GOOD,
              restock: true,
              vendor_recommendation: 1,
              inspection_notes: 'already inspected',
            }),
          ],
        }),
      ),
    );
    const fixture = await build();
    const groups = fixture.componentInstance.itemForms;

    // Vendor touches line 21 only: a condition and a restock answer.
    groups.at(0).controls.condition.setValue(ReturnItemCondition.DAMAGED);
    groups.at(0).controls.restock.setValue('false');
    // Line 22 stays untouched.
    fixture.componentInstance.submitInspection();
    fixture.detectChanges();
    confirmDialog();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.inspect).toHaveBeenCalledTimes(1);
    const payload = api.inspect.mock.calls[0]![1] as { items: InspectReturnItemPayload[] };
    expect(payload.items).toHaveLength(1);
    const sentLine = payload.items[0]!;
    expect(sentLine).toEqual({
      return_item_id: 21,
      condition: ReturnItemCondition.DAMAGED,
      restock: false,
    });
    // Unset fields are omitted entirely — never null.
    expect(sentLine).not.toHaveProperty('vendor_recommendation');
    expect(sentLine).not.toHaveProperty('inspection_notes');
    expect('restock' in sentLine).toBe(true);
  });

  it('sends a restock answer as a boolean, never null', async () => {
    const fixture = await build();
    const group = fixture.componentInstance.itemForms.at(0);
    group.controls.restock.setValue('true');

    fixture.componentInstance.submitInspection();
    fixture.detectChanges();
    confirmDialog();
    await fixture.whenStable();
    fixture.detectChanges();

    const payload = api.inspect.mock.calls[0]![1] as { items: InspectReturnItemPayload[] };
    const sentLine = payload.items[0]!;
    expect(sentLine.restock).toBe(true);
    expect(sentLine.restock).not.toBeNull();
  });

  it('declines to POST when no line actually changed', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    fixture.componentInstance.submitInspection();
    fixture.detectChanges();

    expect(api.inspect).not.toHaveBeenCalled();
    expect(openConfirmDialog()).toBeNull();
    expect(host.textContent).toContain('returns.inspect.noChanges');
  });

  // Audit #12: a slow POST left the submit button live, so a second click
  // could confirm twice. The button locks (and spins) while in flight.
  it('locks the submit while the inspection request is in flight', async () => {
    const inFlight = new Subject<unknown>();
    api.inspect.mockReturnValue(inFlight.asObservable());
    const fixture = await build();
    const component = fixture.componentInstance;

    component.itemForms.at(0).controls.inspection_notes.setValue('Scuffed corner');
    component.submitInspection();
    fixture.detectChanges();
    confirmDialog();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.submitting()).toBe(true);
    const submit = fixture.nativeElement.querySelector(
      '[data-testid="return-inspect-submit"]',
    ) as HTMLButtonElement | null;
    expect(submit?.hasAttribute('disabled')).toBe(true);

    // A second submit attempt while in flight is a no-op: the guard keeps
    // the request single-flight (no second POST, no second dialog).
    component.submitInspection();
    fixture.detectChanges();
    expect(component.submitting()).toBe(true);
    expect(api.inspect).toHaveBeenCalledTimes(1);

    inFlight.next(undefined);
    inFlight.complete();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.submitting()).toBe(false);
    expect(api.inspect).toHaveBeenCalledTimes(1);
  });

  it('renders a per-line field error the row control points at', async () => {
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

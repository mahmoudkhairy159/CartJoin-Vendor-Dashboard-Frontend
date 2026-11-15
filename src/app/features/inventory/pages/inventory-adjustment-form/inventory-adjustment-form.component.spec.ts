import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { InventoryVariant } from '@domain/models/inventory.model';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InventoryApiService } from '../../services/inventory-api.service';
import { InventoryAdjustmentFormComponent } from './inventory-adjustment-form.component';

describe('InventoryAdjustmentFormComponent variant picker', () => {
  const variant = (id: number, name: string): InventoryVariant => ({
    variant_id: id,
    product_id: 9,
    product_name: 'Desk organizer',
    variant_name: name,
    sku: `DESK-${id}`,
  });
  const page = (items: InventoryVariant[]) => ({
    items,
    pagination: {
      total: 30,
      per_page: 20,
      current_page: 1,
      last_page: 2,
      from: 1,
      to: items.length,
    },
  });
  const api = { listVariants: vi.fn(), createAdjustment: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers();
    api.listVariants
      .mockReset()
      .mockReturnValue(of(page([variant(7, 'Oak'), variant(8, 'Walnut')])));
    api.createAdjustment.mockReset().mockReturnValue(of({}));
    TestBed.configureTestingModule({
      imports: [InventoryAdjustmentFormComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: InventoryApiService, useValue: api },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('debounces server searches and requests only page one with twenty results', () => {
    const fixture = TestBed.createComponent(InventoryAdjustmentFormComponent);
    fixture.detectChanges();
    const picker: EntitySelectComponent = fixture.debugElement.query(
      By.directive(EntitySelectComponent),
    ).componentInstance;
    expect(api.listVariants.mock.calls).toEqual([[{ search: undefined, page: 1, per_page: 20 }]]);
    api.listVariants.mockReturnValue(of(page([variant(42, 'Navy')])));
    picker.onSearchInput({ target: { value: 'nav' } } as unknown as Event);
    vi.advanceTimersByTime(200);
    picker.onSearchInput({ target: { value: ' navy ' } } as unknown as Event);
    vi.advanceTimersByTime(299);
    expect(api.listVariants).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(api.listVariants.mock.calls).toEqual([
      [{ search: undefined, page: 1, per_page: 20 }],
      [{ search: 'navy', page: 1, per_page: 20 }],
    ]);
    expect(picker.options()).toEqual([{ id: 42, name: 'Desk organizer · Navy · DESK-42' }]);
  });

  it('keeps independent row selections and submits catalogue variant IDs without a balance record', () => {
    const fixture = TestBed.createComponent(InventoryAdjustmentFormComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.addRow();
    fixture.detectChanges();
    const pickers = fixture.debugElement
      .queryAll(By.directive(EntitySelectComponent))
      .map((element) => element.componentInstance as EntitySelectComponent);
    expect(pickers).toHaveLength(2);
    const first = pickers[0]!;
    const second = pickers[1]!;
    first.selectOption(first.options()[0]!);
    second.selectOption(second.options()[1]!);
    component.form.controls.reason.setValue('Stock count');
    component.items.at(0).controls.quantity_change.setValue(2);
    component.items.at(1).controls.quantity_change.setValue(-1);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.submit();
    expect(api.createAdjustment).toHaveBeenCalledWith(
      {
        reason: 'Stock count',
        notes: null,
        items: [
          { variant_id: 7, quantity_change: 2 },
          { variant_id: 8, quantity_change: -1 },
        ],
      },
      expect.any(Object),
    );
    first.onSearchInput({ target: { value: 'another variant' } } as unknown as Event);
    expect(component.items.at(0).controls.variant_id.value).toBeNull();
    expect(component.items.at(1).controls.variant_id.value).toBe(8);
  });

  it('preserves a selected label and its details while another row searches or is removed', () => {
    const fixture = TestBed.createComponent(InventoryAdjustmentFormComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.addRow();
    fixture.detectChanges();
    const pickers = fixture.debugElement.queryAll(By.directive(EntitySelectComponent));
    const first: EntitySelectComponent = pickers[0]!.componentInstance;
    const second: EntitySelectComponent = pickers[1]!.componentInstance;
    second.selectOption(second.options()[1]!);
    api.listVariants.mockReturnValue(of(page([variant(42, 'Navy')])));
    first.onSearchInput({ target: { value: 'navy' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    component.items.at(1).controls.quantity_change.setValue(3);
    component.items.at(1).controls.variant_id.setValue(8);
    component.removeRow(0);
    fixture.detectChanges();

    const remaining = fixture.debugElement.query(By.directive(EntitySelectComponent));
    expect(remaining.componentInstance).toBe(second);
    expect((remaining.nativeElement.querySelector('input') as HTMLInputElement).value).toBe(
      'Desk organizer · Walnut · DESK-8',
    );
    expect(component.variantDetails(8)).toEqual(variant(8, 'Walnut'));
    expect(component.items.at(0).controls.variant_id.value).toBe(8);
  });

  it('leaves an unsuccessful lookup empty without accepting free text as a variant ID', () => {
    api.listVariants.mockReturnValue(throwError(() => new Error('Unavailable')));
    const fixture = TestBed.createComponent(InventoryAdjustmentFormComponent);
    fixture.detectChanges();
    const picker: EntitySelectComponent = fixture.debugElement.query(
      By.directive(EntitySelectComponent),
    ).componentInstance;
    expect(picker.options()).toEqual([]);
    expect(picker.loading()).toBe(false);
    expect(fixture.componentInstance.items.at(0).controls.variant_id.invalid).toBe(true);
    expect(api.createAdjustment).not.toHaveBeenCalled();
  });
});

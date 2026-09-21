import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { Shipment } from '../../models/shipment.model';
import { ShippingApiService } from '../../services/shipping-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShipmentListComponent } from './shipment-list.component';

describe('ShipmentListComponent', () => {
  const api = { list: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = (items: Shipment[]): Paginated<Shipment> => ({
    items,
    pagination: {
      total: items.length,
      per_page: 15,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  });

  const shipment = (): Shipment =>
    ({
      id: 5,
      carrier: 'Aramex',
      tracking_number: 'TRK-5',
      status: 'pending',
    }) as unknown as Shipment;

  const build = async (
    params: Record<string, string> = {},
  ): Promise<ComponentFixture<ShipmentListComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [ShipmentListComponent],
        providers: [
          provideRouter([{ path: 'shipments', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: ShippingApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(ShipmentListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.list.mockReset();
  });

  // A search that matched nothing is not "no shipments yet".
  it('shows the filtered-empty state when a search returns nothing', async () => {
    api.list.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="shipments-filtered-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="shipments-empty"]')).toBeNull();
    expect(host.textContent).toContain('shipping.list.filteredEmpty.title');
    expect(host.textContent).not.toContain('shipping.list.empty.title');
  });

  it('shows the true-empty state when nothing is filtering the list', async () => {
    api.list.mockReturnValue(of(page([])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="shipments-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="shipments-filtered-empty"]')).toBeNull();
  });

  it('clears the search from the URL when the filtered-empty action is used', async () => {
    api.list.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.clearFilters();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ search: null }) }),
    );
  });

  it('keeps the row action testid the specs depend on', async () => {
    api.list.mockReturnValue(of(page([shipment()])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="view-shipment-5"]')).not.toBeNull();
  });
});

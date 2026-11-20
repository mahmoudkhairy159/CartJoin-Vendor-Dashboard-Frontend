import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { WorkspaceStore } from '@core/auth/workspace.store';
import { Paginated } from '@core/models/paginated.model';
import { signInAsOwner } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { PriceListAgreement, PriceListAgreementsApi } from './price-list-agreements.api';
import { PriceListAgreementsComponent } from './price-list-agreements.component';

describe('PriceListAgreementsComponent', () => {
  const api = { page: vi.fn(), decide: vi.fn() };

  const agreement = (id: number, state: 1 | 2 | 3): PriceListAgreement => ({
    id,
    variant_id: 40 + id,
    state,
    unit_floor: '12.50',
    funding_owner: 1,
    tenant_funding_per_unit: '0.00',
    allow_stacking: false,
    terms: {
      currency_id: 1,
      currency_code: 'EGP',
      company_id: null,
      location_id: null,
      user_group_id: null,
      channel_id: null,
      valid_from: null,
      valid_to: null,
      tiers: [{ min_quantity: 10, price: '11.00' }],
    },
  });

  const page = (items: PriceListAgreement[]): Paginated<PriceListAgreement> => ({
    items,
    pagination: { total: items.length, per_page: 15, current_page: 1, last_page: 1, from: 1, to: items.length },
  });

  const build = async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PriceListAgreementsComponent],
        providers: [
          provideNoopAnimations(),
          provideRouter([]),
          provideTranslateStub(),
          { provide: PriceListAgreementsApi, useValue: api },
          { provide: WorkspaceStore, useValue: { activeTenantId: signal(1) } },
        ],
      })
      .compileComponents();
    signInAsOwner();
    const fixture = TestBed.createComponent(PriceListAgreementsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.page.mockReset();
    api.decide.mockReset();
  });

  it('renders agreements in the shared data table with state chips and no page h1', async () => {
    api.page.mockReturnValue(of(page([agreement(1, 1), agreement(2, 2)])));
    const fixture = await build();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('h1')).toBeNull();
    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelectorAll('app-status-chip').length).toBeGreaterThanOrEqual(2);
    expect(host.textContent).toContain('#41');
    expect(host.querySelectorAll('app-action-button').length).toBeGreaterThan(0);
  });

  it('shows the shared empty state when there are no agreements', async () => {
    api.page.mockReturnValue(of(page([])));
    const fixture = await build();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="price-list-agreements-empty"]')).not.toBeNull();
  });

  it('shows the shared error state when the first load fails', async () => {
    api.page.mockReturnValue(throwError(() => ({ message: 'errors.server' })));
    const fixture = await build();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-error-state')).not.toBeNull();
  });
});

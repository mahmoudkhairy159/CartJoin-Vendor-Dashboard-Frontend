import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { WorkspaceStore } from '@core/auth/workspace.store';
import { Paginated } from '@core/models/paginated.model';
import { signInAsOwner } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { VendorCampaign, VendorFlashSalesApi, VendorProposal } from './vendor-flash-sales.api';
import { VendorFlashSalesComponent } from './vendor-flash-sales.component';

describe('VendorFlashSalesComponent', () => {
  const api = { campaigns: vi.fn(), proposals: vi.fn(), propose: vi.fn(), withdraw: vi.fn(), report: vi.fn() };

  const page = <T>(items: T[]): Paginated<T> => ({
    items,
    pagination: { total: items.length, per_page: 15, current_page: 1, last_page: 1, from: 1, to: items.length },
  });

  const campaign: VendorCampaign = {
    id: 7,
    name: 'Summer sale',
    starts_at: '2026-06-01T00:00:00Z',
    ends_at: '2026-06-02T00:00:00Z',
    phase: 'active',
    accepts_vendor_proposals: true,
  };

  const proposal: VendorProposal = {
    id: 3,
    variant_id: 55,
    sale_price: '9.99',
    stock_limit: 10,
    per_buyer_limit: null,
    max_markdown_per_unit: '2.00',
    allow_stacking: false,
    status: 1,
    status_label: 'Pending',
    reason: null,
  };

  const build = async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorFlashSalesComponent],
        providers: [
          provideNoopAnimations(),
          provideRouter([]),
          provideTranslateStub(),
          { provide: VendorFlashSalesApi, useValue: api },
          { provide: WorkspaceStore, useValue: { activeTenantId: signal(1) } },
        ],
      })
      .compileComponents();
    signInAsOwner();
    const fixture = TestBed.createComponent(VendorFlashSalesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const settle = async (fixture: Awaited<ReturnType<typeof build>>) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
  });

  it('renders campaigns in the shared data table without a page h1', async () => {
    api.campaigns.mockReturnValue(of(page([campaign])));
    const fixture = await build();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('h1')).toBeNull();
    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.textContent).toContain('Summer sale');
  });

  it('shows proposals and a Material proposal form for the selected campaign', async () => {
    api.campaigns.mockReturnValue(of(page([campaign])));
    api.proposals.mockReturnValue(of(page([proposal])));
    const fixture = await build();

    fixture.componentInstance.select(campaign);
    await settle(fixture);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('#55');
    expect(host.querySelectorAll('mat-form-field').length).toBe(5);
    expect(host.querySelector('mat-checkbox')).not.toBeNull();
  });

  it('wires field errors to their inputs once touched', async () => {
    api.campaigns.mockReturnValue(of(page([campaign])));
    api.proposals.mockReturnValue(of(page<VendorProposal>([])));
    const fixture = await build();

    fixture.componentInstance.select(campaign);
    // Non-empty: MatInput deliberately drops aria-invalid on an empty required field.
    fixture.componentInstance.form.controls.sale_price.setValue('12.345');
    fixture.componentInstance.form.controls.sale_price.markAsTouched();
    await settle(fixture);
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('#flash-proposal-price');

    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(input?.getAttribute('aria-describedby')).toContain('flash-proposal-price-error');
    expect(host.querySelector('#flash-proposal-price-error')?.textContent).toContain('validation.moneyFormat');
  });
});

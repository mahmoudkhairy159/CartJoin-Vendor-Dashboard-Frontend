import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { WorkspaceTerms } from '../../models/workspace-terms.model';
import { WorkspaceTermsApiService } from '../../services/workspace-terms-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { WorkspaceTermsComponent } from './workspace-terms.component';

describe('WorkspaceTermsComponent', () => {
  const api = { tenantContext: vi.fn() };

  const terms = (overrides: Partial<WorkspaceTerms> = {}): WorkspaceTerms => ({
    tenant_id: 5,
    vendor_id: 1,
    status: 'approved',
    status_label: 'Approved',
    commission_percentage: '10.00',
    approved_at: '2026-01-02T09:30:00+00:00',
    payout_accounts: [
      {
        id: 1,
        provider: 'Bank',
        external_account_reference: 'ACC-1',
        external_account_reference_masked: '••••6543',
        is_verified: true,
      },
      {
        id: 2,
        provider: 'Wallet',
        external_account_reference: 'ACC-2',
        is_verified: false,
      },
    ],
    tenant_terms: {
      currency_id: 5,
      timezone: 'Africa/Cairo',
      tax_rate: '14.00',
      vendor_marketplace_enabled: true,
      vendor_product_auto_publish: false,
      return_window_days: 14,
    },
    ...overrides,
  });

  const build = async (): Promise<ComponentFixture<WorkspaceTermsComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [WorkspaceTermsComponent],
        providers: [
          provideRouter([]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: WorkspaceTermsApiService, useValue: api },
          { provide: CurrencyLookupService, useValue: { code: (id: number) => of(id === 5 ? 'EGP' : null) } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(WorkspaceTermsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.tenantContext.mockReset();
  });

  it('renders the commercial terms: commission stat, status chip and tenant terms', async () => {
    api.tenantContext.mockReturnValue(of(terms()));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.terms()?.commission_percentage).toBe('10.00');
    // Commission renders through the stat card with its percent suffix.
    expect(host.querySelector('app-stat-card')).not.toBeNull();
    expect(host.textContent).toContain('10.00%');
    // The relationship status chip carries the server-provided label.
    expect(host.querySelector('app-status-chip')?.textContent).toContain('Approved');
    // Tenant terms facts render verbatim; the translate stub echoes keys, so
    // the boolean chips show their label keys.
    expect(host.textContent).toContain('Africa/Cairo');
    expect(host.querySelector('dd bdi')?.textContent).toBe('EGP');
    expect(host.textContent).toContain('14.00');
    expect(host.textContent).toContain('workspaceTerms.yes');
    expect(host.textContent).toContain('workspaceTerms.no');
    // TZ is pinned to UTC in test setup, so the medium timestamp is stable.
    expect(host.textContent).toContain('Jan 2, 2026');
  });

  it('renders the payout accounts through app-data-table with verification chips', async () => {
    api.tenantContext.mockReturnValue(of(terms()));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelectorAll('tr[mat-row]')).toHaveLength(2);
    expect(host.textContent).toContain('••••6543');
    expect(host.textContent).toContain('••••');
    expect(host.textContent).not.toContain('ACC-1');
    expect(host.textContent).not.toContain('ACC-2');
    expect(host.textContent).toContain('workspaceTerms.verified');
    expect(host.textContent).toContain('workspaceTerms.unverified');
  });

  it('shows the inline empty state instead of a table when there are no payout accounts', async () => {
    api.tenantContext.mockReturnValue(of(terms({ payout_accounts: [] })));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-inline-state')).not.toBeNull();
    expect(host.querySelector('app-data-table')).toBeNull();
  });

  it('maps raw relationship values independently of translated display labels', async () => {
    api.tenantContext.mockReturnValue(of(terms()));

    const fixture = await build();
    const component = fixture.componentInstance;

    // Approved → success, suspended → danger, pending → warning (one tone per meaning).
    expect(fixture.nativeElement.querySelector('.app-status-chip--success')).not.toBeNull();

    component.terms.set(terms({ status: 'suspended', status_label: 'Suspended' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-status-chip--danger')).not.toBeNull();

    component.terms.set(terms({ status: 'pending', status_label: 'Pending review' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-status-chip--warning')).not.toBeNull();

    // An unrecognized status must not crash the chip colour — neutral.
    component.terms.set(terms({ status: 'whatever', status_label: 'Whatever' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-status-chip--neutral')).not.toBeNull();
  });

  it('shows the not-found state for an empty payload or a 404', async () => {
    api.tenantContext.mockReturnValue(of(undefined));

    const missing = await build();
    expect(missing.componentInstance.status()).toBe('not-found');
    expect(missing.nativeElement.querySelector('app-not-found-state')).not.toBeNull();

    api.tenantContext.mockReturnValue(throwError(() => ({ statusCode: 404, message: 'nope' })));
    const forbidden = await build();
    expect(forbidden.componentInstance.status()).toBe('not-found');
    expect(forbidden.nativeElement.querySelector('app-not-found-state')).not.toBeNull();
    expect(forbidden.nativeElement.querySelector('app-error-state')).toBeNull();
  });

  it('shows a retryable error state for a non-404 failure, and recovers through reload', async () => {
    api.tenantContext.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'errors.server' })));

    const fixture = await build();

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.nativeElement.querySelector('app-error-state')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('errors.server');

    api.tenantContext.mockReturnValue(of(terms()));
    fixture.componentInstance.reload();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.nativeElement.querySelector('app-error-state')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('10.00%');
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Observable, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { VendorPayoutAccountListItem } from '../../models/vendor-payout-account.model';
import { VendorPayoutAccountsApiService } from '../../services/vendor-payout-accounts-api.service';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { PayoutAccountsTabComponent } from './payout-accounts-tab.component';

/**
 * `VendorPayoutAccountCollection` maps its rows by hand and returns
 * `external_account_reference_masked` — never `external_account_reference`.
 * Only `show` returns the reference in full.
 */
const LIST_ROW: VendorPayoutAccountListItem = {
  id: 7,
  vendor_id: 1,
  tenant_id: 1,
  provider: 'Stripe',
  external_account_reference_masked: '****5678',
  is_verified: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const page = (): Paginated<VendorPayoutAccountListItem> => ({
  items: [LIST_ROW],
  pagination: { total: 1, per_page: 10, current_page: 1, last_page: 1, from: 1, to: 1 },
});

describe('PayoutAccountsTabComponent', () => {
  let fixture: ComponentFixture<PayoutAccountsTabComponent>;
  let component: PayoutAccountsTabComponent;
  let api: {
    list: ReturnType<typeof vi.fn>;
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };

  const DEFAULT_PERMISSIONS = [
    VENDOR_PROFILE_PERMISSIONS.payoutAccountsView,
    VENDOR_PROFILE_PERMISSIONS.payoutAccountsUpdate,
  ];

  const mount = async (
    show: () => Observable<unknown> = () =>
      of({ ...LIST_ROW, external_account_reference: 'acct_12345678' }),
    permissions: readonly PermissionKey[] = DEFAULT_PERMISSIONS,
  ): Promise<void> => {
    TestBed.resetTestingModule();
    api = {
      list: vi.fn((): Observable<unknown> => of(page())),
      show: vi.fn(show),
      destroy: vi.fn((): Observable<unknown> => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(false) })) };

    await TestBed.configureTestingModule({
      imports: [PayoutAccountsTabComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorPayoutAccountsApiService, useFactory: () => api },
        { provide: MatDialog, useFactory: () => dialog },
      ],
    }).compileComponents();

    signInWith([...permissions]);

    fixture = TestBed.createComponent(PayoutAccountsTabComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders the masked reference the list actually returns', async () => {
    await mount();

    // The column used to be keyed `external_account_reference`, which the list
    // response does not carry — the cell printed nothing at all.
    expect(component.columns().map((column) => column.key)).toContain(
      'external_account_reference_masked',
    );
    expect(root().textContent).toContain('****5678');
  });

  it('re-reads the record through `show` before opening the editor', async () => {
    await mount();

    component.edit(LIST_ROW);

    expect(api.show).toHaveBeenCalledWith(7);
    // The dialog must receive the unmasked reference; seeding it from the list
    // row would put `undefined` into a required field.
    expect(dialog.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: { account: expect.objectContaining({ external_account_reference: 'acct_12345678' }) },
      }),
    );
  });

  it('does not open an editor when the record cannot be re-read', async () => {
    await mount(() => throwError(() => ({ statusCode: 404, message: 'Nope' }) as ApiError));

    component.edit(LIST_ROW);

    expect(dialog.open).not.toHaveBeenCalled();
    expect(component.loadingRowId()).toBeNull();
  });

  it('reports the row it is waiting on, then releases it', async () => {
    let emit: ((value: unknown) => void) | undefined;
    await mount(
      () =>
        new Observable((subscriber) => {
          emit = (value) => {
            subscriber.next(value);
            subscriber.complete();
          };
        }),
    );

    component.edit(LIST_ROW);
    expect(component.loadingRowId()).toBe(7);

    // A second click while the first is in flight must not stack requests.
    component.edit(LIST_ROW);
    expect(api.show).toHaveBeenCalledTimes(1);

    emit?.({ ...LIST_ROW, external_account_reference: 'acct_12345678' });
    expect(component.loadingRowId()).toBeNull();
  });

  it('counts the accounts in the card header', async () => {
    await mount();

    expect(component.total()).toBe(1);
  });

  /**
   * The header action is projected into `app-entity-card`'s
   * `[entityCardActions]` slot. Content-projection selectors are matched on
   * the element as authored, so the permission directive goes on the button
   * *inside* a plain `[entityCardActions]` wrapper — the way every other list
   * screen does it. Putting both on one element is the case that silently
   * drops the button.
   */
  it('projects the add button into the card header', async () => {
    await mount(undefined, [
      VENDOR_PROFILE_PERMISSIONS.payoutAccountsView,
      VENDOR_PROFILE_PERMISSIONS.payoutAccountsCreate,
    ]);

    const add = root().querySelector('[data-testid="create-vendor-payout-account"]');
    expect(add).not.toBeNull();
    expect(add?.closest('mat-card-header')).not.toBeNull();
  });

  it('hides the add button without the create permission', async () => {
    await mount();

    expect(root().querySelector('[data-testid="create-vendor-payout-account"]')).toBeNull();
  });
});

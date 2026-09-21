import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { VendorAdminInvite } from '../../models/vendor-admin-invite.model';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorAdminInviteListComponent } from './vendor-admin-invite-list.component';

describe('VendorAdminInviteListComponent', () => {
  const api = { listInvites: vi.fn(), resendInvite: vi.fn(), revokeInvite: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = (items: VendorAdminInvite[]): Paginated<VendorAdminInvite> => ({
    items,
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  });

  const invite = (overrides: Partial<VendorAdminInvite> = {}): VendorAdminInvite => ({
    id: 9,
    email: 'picker@example.test',
    role_id: 2,
    status: 'pending',
    expires_at: '2026-03-04T15:30:00+00:00',
    accepted_at: null,
    revoked_at: null,
    created_at: '2026-03-01T10:00:00+00:00',
    ...overrides,
  });

  const build = async (
    params: Record<string, string> = {},
  ): Promise<ComponentFixture<VendorAdminInviteListComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorAdminInviteListComponent],
        providers: [
          provideRouter([{ path: 'vendor-staff', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: VendorAdminsApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(VendorAdminInviteListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.listInvites.mockReset();
    api.resendInvite.mockReset();
    api.revokeInvite.mockReset();
  });

  // A status filter that matches nothing used to render "No invites yet".
  it('shows the filtered-empty state when a filter returns nothing', async () => {
    api.listInvites.mockReturnValue(of(page([])));

    const fixture = await build({ status: 'revoked' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="vendor-staff-invites-filtered-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="vendor-staff-invites-empty"]')).toBeNull();
  });

  it('shows the true-empty state when nothing is filtering the list', async () => {
    api.listInvites.mockReturnValue(of(page([])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="vendor-staff-invites-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="vendor-staff-invites-filtered-empty"]')).toBeNull();
  });

  it('clears the filters from the URL when the filtered-empty action is used', async () => {
    api.listInvites.mockReturnValue(of(page([])));

    const fixture = await build({ status: 'revoked' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.clearFilters();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ search: null }) }),
    );
  });

  // An expiry printed as a raw UTC string is unreadable and locale-wrong.
  it('formats the expiry instead of printing the backend string', async () => {
    api.listInvites.mockReturnValue(of(page([invite()])));

    const fixture = await build();
    const text: string = fixture.nativeElement.textContent;

    expect(text).not.toContain('2026-03-04T15:30:00+00:00');
    expect(text).toContain('Mar 4, 2026');
  });

  // The back link used to carry `app-link-button`, a class defined only inside
  // another component's encapsulated stylesheet.
  it('renders the back link as a shared action button', async () => {
    api.listInvites.mockReturnValue(of(page([])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;
    const back = host.querySelector('[data-testid="vendor-staff-invites-back"]');

    expect(host.querySelector('.app-link-button')).toBeNull();
    expect(back?.tagName).toBe('A');
    expect(back?.getAttribute('href')).toBe('/vendor-staff');
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRoleDetail } from '../../models/vendor-role-form.model';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorRoleListComponent } from './vendor-role-list.component';

describe('VendorRoleListComponent', () => {
  const api = { listRecords: vi.fn(), destroy: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = (items: VendorRoleDetail[]): Paginated<VendorRoleDetail> => ({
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

  const role = (): VendorRoleDetail => ({
    id: 1,
    vendor_id: 1,
    name: 'Fulfilment',
    permission_type: VendorRolePermissionType.ALL,
    admins_count: 0,
  });

  const build = async (
    params: Record<string, string> = {},
  ): Promise<ComponentFixture<VendorRoleListComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorRoleListComponent],
        providers: [
          provideRouter([{ path: 'vendor-roles', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: VendorRolesApiService, useValue: api },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(VendorRoleListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.listRecords.mockReset();
    api.destroy.mockReset();
  });

  // Searching for something that does not exist used to claim "No roles yet"
  // and offer a Create button — the true-empty state for a filtered list.
  it('shows the filtered-empty state when a search returns nothing', async () => {
    api.listRecords.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="vendor-roles-filtered-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="vendor-roles-empty"]')).toBeNull();
    expect(host.textContent).toContain('vendorRoles.list.filteredEmpty.title');
    expect(host.textContent).not.toContain('vendorRoles.list.empty.title');
  });

  it('shows the true-empty state when nothing is filtering the list', async () => {
    api.listRecords.mockReturnValue(of(page([])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="vendor-roles-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="vendor-roles-filtered-empty"]')).toBeNull();
  });

  it('clears the search from the URL when the filtered-empty action is used', async () => {
    api.listRecords.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.clearFilters();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ search: null }) }),
    );
  });

  it('still renders the table when the page has rows', async () => {
    api.listRecords.mockReturnValue(of(page([role()])));

    const fixture = await build({ search: 'ful' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-data-table')).not.toBeNull();
    expect(host.querySelector('[data-testid="vendor-roles-filtered-empty"]')).toBeNull();
  });
});

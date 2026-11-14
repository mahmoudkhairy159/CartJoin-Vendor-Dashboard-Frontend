import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRoleDetail } from '../../models/vendor-role-form.model';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorRoleDetailComponent } from './vendor-role-detail.component';

describe('VendorRoleDetailComponent', () => {
  const rolesApi = { showRecord: vi.fn(), destroy: vi.fn() };
  const permissionsApi = { groups: vi.fn() };

  const role = (overrides: Partial<VendorRoleDetail> = {}): VendorRoleDetail => ({
    id: 4,
    vendor_id: 1,
    name: 'Fulfilment',
    permission_type: VendorRolePermissionType.CUSTOM,
    permissions: ['products.index' as PermissionKey],
    admins_count: 2,
    ...overrides,
  });

  const build = async (): Promise<ComponentFixture<VendorRoleDetailComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorRoleDetailComponent],
        providers: [
          provideRouter([{ path: 'vendor-roles', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: VendorRolesApiService, useValue: rolesApi },
          { provide: PermissionsApiService, useValue: permissionsApi },
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '4' })), queryParamMap: of(convertToParamMap({})) } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(VendorRoleDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    rolesApi.showRecord.mockReset();
    rolesApi.destroy.mockReset();
    permissionsApi.groups.mockReset();
    permissionsApi.groups.mockReturnValue(
      of([
        {
          slug: 'products',
          label: 'Products',
          permissions: [{ key: 'products.index', label: 'List products' }],
        },
      ]),
    );
  });

  // The grants used to render as raw backend keys in a bare <ul> whose class
  // had no style rule anywhere — browser-default bullets, untranslated keys.
  it('renders the granted permissions through the read-only permission matrix', async () => {
    rolesApi.showRecord.mockReturnValue(of(role()));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('app-permission-matrix')).not.toBeNull();
    expect(host.querySelector('.vendor-role-detail__permissions')).toBeNull();
    // The catalogue label, not the raw `products.index` key.
    expect(host.textContent).toContain('List products');
  });

  it('locks every checkbox in the matrix', async () => {
    rolesApi.showRecord.mockReturnValue(of(role()));

    const fixture = await build();
    const boxes: HTMLInputElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('app-permission-matrix input[type="checkbox"]'),
    );

    expect(boxes.length).toBeGreaterThan(0);
    expect(boxes.every((box) => box.disabled)).toBe(true);
  });

  // The catalogue only supplies labels: losing it must not fail the page, and
  // the matrix still lists the keys through its unknown-group panel.
  it('degrades to the raw keys when the permission catalogue fails', async () => {
    rolesApi.showRecord.mockReturnValue(of(role()));
    permissionsApi.groups.mockReturnValue(throwError(() => ({ statusCode: 500, message: 'x' })));

    const fixture = await build();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.permissionGroups()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('products.index');
  });

  it('shows no matrix for a role that grants everything', async () => {
    rolesApi.showRecord.mockReturnValue(
      of(role({ permission_type: VendorRolePermissionType.ALL, permissions: [] })),
    );

    const fixture = await build();

    expect(fixture.nativeElement.querySelector('app-permission-matrix')).toBeNull();
  });
});

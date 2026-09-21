import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorRoleFormComponent } from './vendor-role-form.component';

describe('VendorRoleFormComponent', () => {
  const rolesApi = { showRecord: vi.fn(), createRecord: vi.fn(), updateRecord: vi.fn() };
  const permissionsApi = { groups: vi.fn() };

  const build = async (): Promise<ComponentFixture<VendorRoleFormComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorRoleFormComponent],
        providers: [
          provideRouter([{ path: 'vendor-roles', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: VendorRolesApiService, useValue: rolesApi },
          { provide: PermissionsApiService, useValue: permissionsApi },
          { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({})) } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(VendorRoleFormComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const fillNames = (fixture: ComponentFixture<VendorRoleFormComponent>): void => {
    fixture.componentInstance.form.patchValue({
      en: { name: 'Fulfilment' },
      ar: { name: 'التنفيذ' },
    });
  };

  beforeEach(() => {
    rolesApi.showRecord.mockReset();
    rolesApi.createRecord.mockReset();
    rolesApi.updateRecord.mockReset();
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

  // `permissions => array|required_if:permission_type,custom`, so an empty
  // custom selection is a 422 the client can catch — and could not render at
  // all before the matrix got its own label/error pair.
  it('blocks a custom role with no permission selected', async () => {
    const fixture = await build();
    fillNames(fixture);
    fixture.componentInstance.form.controls.permission_type.setValue(
      VendorRolePermissionType.CUSTOM,
    );
    fixture.detectChanges();

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(rolesApi.createRecord).not.toHaveBeenCalled();
    const error = fixture.nativeElement.querySelector('#vendor-role-permissions-error');
    expect(error?.getAttribute('role')).toBe('alert');
    expect(error?.textContent).toContain('vendorRoles.form.errors.permissionsRequired');
  });

  it('names the matrix without an inert label association', async () => {
    const fixture = await build();
    fixture.componentInstance.form.controls.permission_type.setValue(
      VendorRolePermissionType.CUSTOM,
    );
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('label[for="vendor-role-permissions-label"]')).toBeNull();
    expect(
      host.querySelector('[aria-labelledby="vendor-role-permissions-label"]'),
    ).not.toBeNull();
  });

  it('renders a field-level 422 on the permissions payload', async () => {
    const fixture = await build();
    fillNames(fixture);
    fixture.componentInstance.form.controls.permission_type.setValue(
      VendorRolePermissionType.CUSTOM,
    );
    fixture.componentInstance.onPermissionsChange(['products.index']);
    rolesApi.createRecord.mockReturnValue(
      throwError(
        (): ApiError => ({
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { permissions: ['That permission is not allowed.'] },
        }),
      ),
    );

    fixture.componentInstance.submit();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('#vendor-role-permissions-error')?.textContent,
    ).toContain('That permission is not allowed.');
  });

  // Switching back to 'all' must drop both the stale selection and its
  // validator, or the form stays invalid on a payload that carries no
  // `permissions` key at all.
  it('clears the selection and the validator when all permissions is picked', async () => {
    const fixture = await build();
    fillNames(fixture);
    fixture.componentInstance.form.controls.permission_type.setValue(
      VendorRolePermissionType.CUSTOM,
    );
    fixture.componentInstance.onPermissionsChange(['products.index']);
    fixture.componentInstance.form.controls.permission_type.setValue(VendorRolePermissionType.ALL);
    rolesApi.createRecord.mockReturnValue(of({ id: 7 }));

    fixture.componentInstance.submit();
    await fixture.whenStable();

    expect(fixture.componentInstance.form.controls.permissions.value).toEqual([]);
    const payload = rolesApi.createRecord.mock.calls[0]?.[0] as Record<string, unknown>;
    expect('permissions' in payload).toBe(false);
  });
});

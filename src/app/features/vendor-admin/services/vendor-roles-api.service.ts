import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { Paginated } from '@core/models/paginated.model';
import { VendorRoleDetail, VendorRolePayload } from '../models/vendor-role-form.model';

/**
 * `Modules/VendorAdmin/routes/vendor-api.php` — `/vendor-roles`:
 *
 * ```
 * GET    vendor-roles                index
 * GET    vendor-roles/list-dropdown  listDropdown
 * POST   vendor-roles                store
 * GET    vendor-roles/{id}           show
 * PUT    vendor-roles/{id}           update
 * DELETE vendor-roles/{id}           destroy
 * ```
 *
 * `listDropdown()` is inherited unchanged from {@link CrudApiService} — it
 * already targets `${resourcePath}/list-dropdown` and returns
 * `Paginated<DropdownOption>`, which is exactly this route's shape.
 */
@Injectable({ providedIn: 'root' })
export class VendorRolesApiService extends CrudApiService<VendorRoleDetail> {
  /** No toggle-active, export, or import routes on this resource. */
  override readonly toggleActive = undefined as never;
  override readonly startExport = undefined as never;
  override readonly exportStatus = undefined as never;
  override readonly downloadExport = undefined as never;
  override readonly startImport = undefined as never;
  override readonly startImportValidation = undefined as never;
  override readonly importValidationStatus = undefined as never;

  constructor() {
    super(inject(ApiClient), 'vendor-roles');
  }

  listRecords(
    filters: Record<string, string | number | undefined> = {},
  ): Observable<Paginated<VendorRoleDetail> | undefined> {
    return this.list(filters);
  }

  showRecord(id: number): Observable<VendorRoleDetail | undefined> {
    return this.show(id);
  }

  createRecord(payload: VendorRolePayload): Observable<VendorRoleDetail | undefined> {
    return this.create(payload as unknown as Partial<VendorRoleDetail>);
  }

  updateRecord(id: number, payload: VendorRolePayload): Observable<VendorRoleDetail | undefined> {
    return this.update(id, payload as unknown as Partial<VendorRoleDetail>);
  }
}

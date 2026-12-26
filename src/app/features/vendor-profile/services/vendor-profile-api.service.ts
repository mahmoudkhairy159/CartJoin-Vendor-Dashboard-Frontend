import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { VendorProfile, VendorProfileUpdatePayload } from '../models/vendor-profile.model';
import { WorkspaceCommerce } from '../models/workspace-commerce.model';

const RESOURCE_PATH = 'vendors/me';

/**
 * Single-entity self-service for the acting vendor's own organization
 * profile (`GET`/`PUT /vendors/me`) — not a `CrudApiService` subclass, since
 * there is no list, no `:id` and no create/destroy on this resource.
 *
 * `update()` answers a message-only envelope (`VendorController::update()`
 * returns `messageResponse(...)`, not a `VendorResource`) — callers must
 * re-fetch via {@link show} to reflect the saved values (including a new
 * `logo_url` once storage finishes processing the upload).
 */
@Injectable({ providedIn: 'root' })
export class VendorProfileApiService {
  private readonly api = inject(ApiClient);

  show(): Observable<VendorProfile | undefined> {
    return this.api.get<VendorProfile>(RESOURCE_PATH);
  }

  commerce(page: number): Observable<WorkspaceCommerce | undefined> {
    return this.api.get<WorkspaceCommerce>(`${RESOURCE_PATH}/commerce`, { params: { page } });
  }

  /**
   * `payload` is a `FormData` only when a new logo is attached — `logo` is an
   * `image` rule on `UpdateVendorRequest`, and Laravel cannot parse a `PUT`
   * multipart body directly, hence the `_method` override.
   */
  update(payload: VendorProfileUpdatePayload | FormData): Observable<void | undefined> {
    if (payload instanceof FormData) {
      payload.set('_method', 'PUT');
      return this.api.post<void>(RESOURCE_PATH, payload);
    }
    return this.api.put<void>(RESOURCE_PATH, payload);
  }
}

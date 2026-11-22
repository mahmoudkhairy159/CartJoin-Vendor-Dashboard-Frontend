import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { openDocumentLink } from '@shared/utils/open-document-link';
import { VendorDocument } from '../models/vendor-document.model';

const RESOURCE_PATH = 'vendor-documents';

/**
 * `Modules/Vendor/App/Http/Controllers/Vendor/VendorDocumentController.php`
 * declares only `index`/`store`/`show` — there is no `update`/`destroy` route
 * on the backend, so this is a narrow, hand-written service rather than a
 * `CrudApiService<VendorDocument>` subclass (which would expose `update()`/
 * `destroy()` methods that would 404 against the real API).
 *
 * `store()` answers a message-only envelope (no `VendorDocumentResource` in
 * the response) — reload the list after a successful upload.
 */
@Injectable({ providedIn: 'root' })
export class VendorDocumentsApiService {
  private readonly api = inject(ApiClient);
  private readonly document = inject(DOCUMENT);

  list(
    filters: Record<string, QueryParamValue> = {},
  ): Observable<Paginated<VendorDocument> | undefined> {
    return this.api.get<Paginated<VendorDocument>>(RESOURCE_PATH, {
      params: toQueryParams(filters),
    });
  }

  show(id: number): Observable<VendorDocument | undefined> {
    return this.api.get<VendorDocument>(`${RESOURCE_PATH}/${id}`);
  }

  openFile(id: number): Observable<void> {
    return openDocumentLink(this.document, () => this.show(id));
  }

  /** `formData` carries `type` and the `path` file (`StoreVendorDocumentRequest`). */
  store(formData: FormData): Observable<void | undefined> {
    return this.api.post<void>(RESOURCE_PATH, formData);
  }
}

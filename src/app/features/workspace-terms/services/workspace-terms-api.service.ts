import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { WorkspaceTerms } from '../models/workspace-terms.model';

/**
 * `Modules/Settings/routes/vendor-api.php`
 * (`Modules/Settings/App/Http/Controllers/Vendor/SettingController`).
 * A single read-only route, dual-scoped by the vendor's JWT and the active
 * `X-Tenant-ID` workspace (already validated as an APPROVED `tenant_vendors`
 * row by `ResolveVendorTenantMiddleware`). No write route exists — vendors
 * read their commercial terms, never set them.
 */
@Injectable({ providedIn: 'root' })
export class WorkspaceTermsApiService {
  private readonly api = inject(ApiClient);

  tenantContext(): Observable<WorkspaceTerms | undefined> {
    return this.api.get<WorkspaceTerms>('settings/tenant-context');
  }
}

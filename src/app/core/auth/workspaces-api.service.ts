import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { Workspace } from './workspace.store';

/**
 * The shape backing `GET /vendor/tenant-workspaces`, no `X-Tenant-ID`
 * required.
 *
 * Confirmed against the finished backend: the endpoint only ever returns the
 * vendor admin's *approved* `tenant_vendors` rows — a vendor with zero
 * approved workspaces gets `data: []`, not an error, and pending/rejected
 * relationships are never included. So no client-side status filtering is
 * needed here; `status` is only kept on the resource type for completeness
 * (it arrives as the raw `TenantVendorStatus` int enum, not a string).
 *
 * Tenant display fields are nested under `tenant`, not flat on the row.
 */
export interface TenantWorkspaceResource {
  tenant_vendor_id: number;
  status: number;
  commission_percentage: string;
  approved_at: string | null;
  tenant: {
    id: number;
    code?: string | null;
    name: string;
    logo_url?: string | null;
  };
}

@Injectable({ providedIn: 'root' })
export class WorkspacesApiService {
  private readonly api = inject(ApiClient);

  list(): Observable<Workspace[]> {
    return this.api.get<TenantWorkspaceResource[]>('/tenant-workspaces').pipe(
      map((rows) =>
        // No `status` filter: the endpoint itself never returns anything but
        // approved rows (confirmed against the backend), so filtering here
        // would be dead code, not defense in depth.
        (rows ?? []).map(
          (row): Workspace => ({
            tenantId: row.tenant.id,
            name: row.tenant.name,
            code: row.tenant.code ?? undefined,
            logoUrl: row.tenant.logo_url ?? null,
          }),
        ),
      ),
    );
  }
}

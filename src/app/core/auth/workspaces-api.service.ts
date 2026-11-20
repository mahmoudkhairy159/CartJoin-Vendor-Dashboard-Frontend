import { Injectable, inject } from '@angular/core';
import { Paginated, offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { Workspace, WorkspacePage } from './workspace.store';

/**
 * The shape backing `GET /vendor/tenant-workspaces`, no `X-Tenant-ID`
 * required.
 *
 * Confirmed against the finished backend: the endpoint only ever returns the
 * vendor admin's *approved* `tenant_vendors` rows — a vendor with zero
 * approved workspaces gets an empty page and pending/rejected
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

  list(page = 1, perPage = 20, selectedTenantId: number | null = null): Observable<WorkspacePage> {
    type Response = Paginated<TenantWorkspaceResource> & { selected_workspace?: TenantWorkspaceResource };
    const params = offsetPageParams(page, perPage);
    return this.api
      .get<Response>('/tenant-workspaces', {
        params: selectedTenantId === null ? params : { ...params, selected_tenant_id: selectedTenantId },
      })
      .pipe(
        map((result) => {
          if (!result) throw new Error('Missing workspace page');
          return {
            items: result.items.map(toWorkspace),
            pagination: result.pagination,
            selectedWorkspace: result.selected_workspace ? toWorkspace(result.selected_workspace) : null,
          };
        }),
      );
  }
}

function toWorkspace(row: TenantWorkspaceResource): Workspace {
  return {
    tenantId: row.tenant.id,
    name: row.tenant.name,
    code: row.tenant.code ?? undefined,
    logoUrl: row.tenant.logo_url ?? null,
  };
}

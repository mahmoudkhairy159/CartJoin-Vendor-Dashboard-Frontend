import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { PermissionCatalogue, PermissionGroupView } from '@domain/models/permission-catalogue.model';

/**
 * `GET /permissions` — `auth:vendor-api` only, no `vendorPermission:` gate of
 * its own (every signed-in staff member can read the catalogue; whether they
 * can *use* it to build a role is what `vendor-roles.create`/`.update` gate).
 * Feeds `<app-permission-matrix>` on the role form exactly like the tenant
 * dashboard's own equivalent catalogue call.
 */
@Injectable({ providedIn: 'root' })
export class PermissionsApiService {
  private readonly api = inject(ApiClient);

  catalogue(): Observable<PermissionCatalogue | undefined> {
    return this.api.get<PermissionCatalogue>('/permissions');
  }

  /** The catalogue reshaped into `PermissionGroupView[]`, sorted by the server's `sort`. */
  groups(): Observable<readonly PermissionGroupView[]> {
    return this.catalogue().pipe(
      map((catalogue) => {
        if (!catalogue) {
          return [];
        }

        return Object.entries(catalogue)
          .sort(([, a], [, b]) => a.sort - b.sort)
          .map(
            ([slug, group]): PermissionGroupView => ({
              slug,
              label: group.name,
              permissions: group.permissions.map((permission) => ({
                key: permission.key,
                label: permission.name,
              })),
            }),
          );
      }),
    );
  }
}

import { Injectable, computed, inject } from '@angular/core';

import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { I18nService } from '@core/i18n/i18n.service';
import { environment } from '../../../environments/environment';

/** Scope shared reference responses to the workspace and its authenticated reader. */
@Injectable({ providedIn: 'root' })
export class ReferenceScope {
  private readonly session = inject(SessionStore);
  private readonly workspaces = inject(WorkspaceStore);
  private readonly i18n = inject(I18nService);

  readonly locale = this.i18n.language;
  readonly scope = computed(() => {
    const actor = this.session.vendorAdmin();
    const tenantId = this.workspaces.activeTenantId();
    return actor && tenantId !== null
      ? JSON.stringify([environment.apiBaseUrl, tenantId, actor.vendor_id, actor.id, actor.role_id])
      : null;
  });
}

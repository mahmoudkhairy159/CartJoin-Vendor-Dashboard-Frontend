import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { AuthService } from '@core/auth/auth.service';
import { ChangePasswordRequest, DeviceRegistrationRequest } from '@core/auth/auth.models';

/**
 * The vendor admin's own account-settings endpoints — distinct from the
 * org-level Vendor Profile/Settings feature (`GET/PUT /vendors/me`), which is
 * a separate feature area per the Phase 1 plan §2.5/§3.1.
 *
 * Paths per the Phase 1 plan §6: unlike the tenant dashboard (`/change-password`,
 * `/auth/update-fcm-token`, `DELETE /auth/account`), the vendor guard exposes
 * these under `/me/*`.
 */
@Injectable({ providedIn: 'root' })
export class ProfileApiService {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthService);

  changePassword(payload: ChangePasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/me/change-password', payload);
  }

  /**
   * Registers this browser/device for push. Write-only: there is no
   * `get-fcm-token` on this guard either, so registered devices cannot be
   * listed back — no UI is built against this in Phase 1 per the task scope.
   */
  updateFcmToken(payload: DeviceRegistrationRequest): Observable<void | undefined> {
    return this.api.post<void>('/me/update-fcm-token', payload);
  }

  deleteAccount(): Observable<void | undefined> {
    return this.api.delete<void>('/me/account').pipe(tap(() => this.auth.closeSessionAndRedirect()));
  }
}

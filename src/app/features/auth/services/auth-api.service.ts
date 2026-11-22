import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import {
  ForgotPasswordRequest,
  LoginRequest,
  LoginResponse,
  ProfileUpdateRequest,
  ResetPasswordRequest,
  TokenResponse,
  VerifyOtpCodeRequest,
} from '@core/auth/auth.models';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { VendorAdmin } from '@domain/models/vendor-admin.model';

/**
 * The `vendor-api` session endpoints (`Modules/Auth/routes/vendor-api.php`).
 *
 * `change-password`, `update-fcm-token`, and account deletion deliberately
 * live outside `AuthApiService` — the vendor guard exposes those under `/me/*`
 * (per the Phase 1 plan §2.5, not `/auth/*` like the tenant surface) and are
 * owned by the vendor admin's own account-settings feature
 * (`features/profile/services/profile-api.service.ts`).
 */
@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly api = inject(ApiClient);

  login(payload: LoginRequest): Observable<LoginResponse | undefined> {
    return this.api.post<LoginResponse>('/auth/login', payload);
  }

  logout(): Observable<void | undefined> {
    return this.api.post<void>('/auth/logout');
  }

  refreshToken(): Observable<TokenResponse | undefined> {
    return this.api.post<TokenResponse>('/auth/refresh-token');
  }

  getInfo(background = false): Observable<VendorAdmin | undefined> {
    if (background) {
      const context = new HttpContext().set(SKIP_GLOBAL_LOADING, true).set(SKIP_FORBIDDEN_TOAST, true);
      return this.api.get<VendorAdmin>('/auth/get-info', { context });
    }
    return this.api.get<VendorAdmin>('/auth/get-info');
  }

  updateInfo(payload: ProfileUpdateRequest): Observable<VendorAdmin | undefined> {
    return this.api.post<VendorAdmin>('/auth/update-info', payload);
  }

  forgotPassword(payload: ForgotPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/forgot-password', payload);
  }

  resendOtpCode(payload: ForgotPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/resend-otp-code', payload);
  }

  verifyOtpCode(payload: VerifyOtpCodeRequest): Observable<void | undefined> {
    return this.api.post<void>('/verify-otp-code', payload);
  }

  resetPassword(payload: ResetPasswordRequest): Observable<void | undefined> {
    return this.api.post<void>('/reset-password', payload);
  }
}

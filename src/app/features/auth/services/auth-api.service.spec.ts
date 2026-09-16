import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';

import { AuthApiService } from './auth-api.service';
import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { apiUrl } from '../../../../testing/api-url';

describe('AuthApiService', () => {
  let service: AuthApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the paths and verbs declared in Modules/Auth/routes/vendor-api.php', () => {
    service.login({ identity: 'owner', password: 'secret' }).subscribe();
    expectRequest(apiUrl('/auth/login'), 'POST').flush(
      envelope({ vendor_admin: vendorAdmin(), token: 't', expires_in_minutes: 60 }),
    );

    service.logout().subscribe();
    expectRequest(apiUrl('/auth/logout'), 'POST').flush(message());

    service.refreshToken().subscribe();
    expectRequest(apiUrl('/auth/refresh-token'), 'POST').flush(
      envelope({ token: 't2', expires_in_minutes: 60 }),
    );

    service.getInfo().subscribe();
    expectRequest(apiUrl('/auth/get-info'), 'GET').flush(envelope(vendorAdmin()));

    service.updateInfo({ name: 'Store Owner', email: 'owner@example.com' }).subscribe();
    expectRequest(apiUrl('/auth/update-info'), 'POST').flush(envelope(vendorAdmin()));

    service.forgotPassword({ email: 'owner@example.com' }).subscribe();
    expectRequest(apiUrl('/forgot-password'), 'POST').flush(message());

    service.resendOtpCode({ email: 'owner@example.com' }).subscribe();
    expectRequest(apiUrl('/resend-otp-code'), 'POST').flush(message(201), {
      status: 201,
      statusText: 'Created',
    });

    service.verifyOtpCode({ email: 'owner@example.com', code: '123456' }).subscribe();
    expectRequest(apiUrl('/verify-otp-code'), 'POST').flush(message(201), {
      status: 201,
      statusText: 'Created',
    });

    service
      .resetPassword({
        email: 'owner@example.com',
        code: '123456',
        password: 'Strong1!',
        password_confirmation: 'Strong1!',
      })
      .subscribe();
    expectRequest(apiUrl('/reset-password'), 'POST').flush(message());
  });

  it('sends no tenant scope on any auth call', () => {
    service.login({ identity: 'owner', password: 'secret' }).subscribe();

    const request = http.expectOne(apiUrl('/auth/login'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(request.request.body).toEqual({ identity: 'owner', password: 'secret' });
    request.flush(envelope({ vendor_admin: vendorAdmin(), token: 't', expires_in_minutes: 60 }));
  });

  function expectRequest(url: string, method: string) {
    const request = http.expectOne(url);
    expect(request.request.method).toBe(method);
    return request;
  }
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function message(statusCode = 200) {
  return { success: true, statusCode, message: 'ok' };
}

function vendorAdmin(): VendorAdmin {
  return {
    id: 1,
    vendor_id: 1,
    role_id: 1,
    email: 'owner@example.com',
    name: 'Store Owner',
    is_active: true,
    is_owner: true,
    image_url: null,
    created_at: '2026-08-15',
    updated_at: '2026-08-15',
    role: {
      id: 1,
      vendor_id: 1,
      name: 'Owner',
      permission_type: VendorRolePermissionType.ALL,
    },
  };
}

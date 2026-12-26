import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../../testing/api-url';
import { VendorAdminsApiService } from './vendor-admins-api.service';

describe('VendorAdminsApiService invitations', () => {
  let http: HttpTestingController;
  let staff: VendorAdminsApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    staff = TestBed.inject(VendorAdminsApiService);
  });

  afterEach(() => http.verify());

  it('omits unset filters on the initial invitation request', () => {
    staff.listInvites().subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('vendor-staff/invites'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys()).toEqual(['per_page']);
    expect(request.request.params.get('per_page')).toBe('15');
    request.flush({ success: true, data: [] });
  });

  it('preserves the selected status, search and page', () => {
    staff.listInvites({ status: 'pending', search: 'Ali', page: 2, per_page: 25 }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('vendor-staff/invites'));
    const params = request.request.params;
    expect(params.get('status')).toBe('pending');
    expect(params.get('search')).toBe('Ali');
    expect(params.get('page')).toBe('2');
    expect(params.get('per_page')).toBe('25');
    request.flush({ success: true, data: [] });
  });
});

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { VendorDocument } from '../../models/vendor-document.model';
import { VendorDocumentsApiService } from '../../services/vendor-documents-api.service';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { DocumentsTabComponent } from './documents-tab.component';

describe('DocumentsTabComponent', () => {
  let fixture: ComponentFixture<DocumentsTabComponent>;
  let component: DocumentsTabComponent;

  const mount = async (documents: readonly VendorDocument[]): Promise<void> => {
    TestBed.resetTestingModule();
    const api = {
      list: vi.fn((): Observable<Paginated<VendorDocument>> => of(page(documents))),
      store: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [DocumentsTabComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: VendorDocumentsApiService, useFactory: () => api },
      ],
    }).compileComponents();

    signInWith([VENDOR_PROFILE_PERMISSIONS.documentsView]);
    fixture = TestBed.createComponent(DocumentsTabComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('shows expiry risk separately from an earlier approval', async () => {
    await mount([document({ status: 2, expires_on: '2026-11-17', is_expired: true, expires_soon: false })]);
    expect(component.hasExpiryRisk()).toBe(true);
    expect(root().textContent).toContain('vendorProfile.documents.expiry.expired');
    expect(root().textContent).toContain('2026-11-17');
    expect(component.page()?.items[0]?.status).toBe(2);
  });

  it('formats the upload timestamp instead of printing the raw ISO string', async () => {
    await mount([document({ created_at: '2026-08-01T09:12:44+00:00' })]);

    expect(root().textContent).not.toContain('2026-08-01T09:12:44+00:00');
  });

  it('falls back to a plain notice when a document carries no url', async () => {
    await mount([document({ url: '' })]);

    expect(root().querySelector('a[target="_blank"]')).toBeNull();
    expect(root().textContent).toContain('vendorProfile.documents.previewUnavailable');
  });

  /**
   * `VendorDocumentResource` exposes no `rejection_reason`, so the honest thing
   * is to say the reason lives with the marketplace rather than imply one is
   * coming.
   */
  it('names the missing rejection reason only when something was rejected', async () => {
    await mount([document({ status: 1 })]);
    expect(component.hasRejected()).toBe(false);
    expect(root().querySelector('[data-testid="vendor-documents-rejected-notice"]')).toBeNull();

    await mount([document({ status: 3 })]);
    expect(component.hasRejected()).toBe(true);
    expect(
      root().querySelector('[data-testid="vendor-documents-rejected-notice"]')?.textContent,
    ).toContain('vendorProfile.documents.rejectedNotice');
  });

  it('offers no edit or delete action, because the backend has no such route', async () => {
    await mount([document()]);

    expect(root().textContent).not.toContain('actions.edit');
    expect(root().textContent).not.toContain('actions.delete');
  });
});

function document(overrides: Partial<VendorDocument> = {}): VendorDocument {
  return {
    id: 4,
    vendor_id: 1,
    type: 1,
    status: 2,
    path: 'vendor-documents/4.pdf',
    url: 'https://cdn.test/4.pdf',
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    ...overrides,
  };
}

function page(items: readonly VendorDocument[]): Paginated<VendorDocument> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

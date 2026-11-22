import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { ListStatus } from '@shared/utils/list-page';
import { VendorDocument } from '../../models/vendor-document.model';
import { VendorDocumentsApiService } from '../../services/vendor-documents-api.service';
import { VENDOR_PROFILE_PERMISSIONS } from '../../vendor-profile.permissions';
import { DocumentUploadDialogComponent } from './document-upload-dialog.component';

/**
 * Upload-only sub-resource — no edit/delete row action exists because the
 * backend has no `update`/`destroy` route for `vendor-documents`
 * (`VendorDocumentController` declares only `index`/`store`/`show`).
 * Correcting a rejected upload means uploading a new document, not editing
 * the old row, so the only action here is "Upload document".
 */
@Component({
  selector: 'app-vendor-documents-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatFormFieldModule,
    MatSelectModule,
    HasPermissionDirective,
    ActionButtonComponent,
    AlertComponent,
    DataTableComponent,
    DataTableCellDirective,
    EntityCardComponent,
    ListPageComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './documents-tab.component.html',
})
export class DocumentsTabComponent {
  private readonly api = inject(VendorDocumentsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  openFile(document: VendorDocument): void {
    this.api.openFile(document.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: () => this.toast.error(this.i18n.instant('vendorProfile.documents.previewUnavailable')),
    });
  }

  readonly permissionKeys = VENDOR_PROFILE_PERMISSIONS;

  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<VendorDocument> | null>(null);
  readonly errorMessage = signal('errors.generic');
  readonly expiryFilter = signal('');
  readonly hasExpiryRisk = computed(() =>
    (this.page()?.items ?? []).some((row) => row.is_expired || row.expires_soon),
  );
  private readonly pageIndex = signal(1);
  private readonly perPage = signal(10);

  readonly hasItems = computed(() => (this.page()?.items.length ?? 0) > 0);
  readonly total = computed(() => this.page()?.pagination.total ?? null);

  /**
   * Drives the standing notice above the table. `VendorDocumentResource`
   * exposes no `rejection_reason`, so a rejected row is all the vendor gets —
   * the notice names that gap instead of leaving them staring at "Rejected".
   */
  readonly hasRejected = computed(() =>
    (this.page()?.items ?? []).some((document) => document.status === 3),
  );

  readonly typeLabels = translatedComputed<Readonly<Record<number, string>>>(() => ({
    1: this.i18n.instant('vendorProfile.documents.types.tradeLicense'),
    2: this.i18n.instant('vendorProfile.documents.types.taxCertificate'),
    3: this.i18n.instant('vendorProfile.documents.types.bankStatement'),
    4: this.i18n.instant('vendorProfile.documents.types.identityDocument'),
    5: this.i18n.instant('vendorProfile.documents.types.other'),
  }));

  readonly statusLabels = translatedComputed<Readonly<Record<number, string>>>(() => ({
    1: this.i18n.instant('vendorProfile.documents.statuses.pending'),
    2: this.i18n.instant('vendorProfile.documents.statuses.approved'),
    3: this.i18n.instant('vendorProfile.documents.statuses.rejected'),
  }));


  readonly columns = translatedComputed(() => [
    { key: 'type', header: this.i18n.instant('vendorProfile.documents.columns.type') },
    { key: 'status', header: this.i18n.instant('vendorProfile.documents.columns.status') },
    { key: 'expires_on', header: this.i18n.instant('vendorProfile.documents.expiry.date') },
    { key: 'file', header: this.i18n.instant('vendorProfile.documents.columns.file') },
    {
      key: 'created_at',
      header: this.i18n.instant('vendorProfile.documents.columns.uploadedAt'),
    },
  ]);

  constructor() {
    this.load();
  }

  filterExpiry(value: string): void {
    this.expiryFilter.set(value);
    this.pageIndex.set(1);
    this.load();
  }

  reload(): void {
    this.load();
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.pageIndex.set(event.page);
    this.perPage.set(event.per_page);
    this.load();
  }

  upload(): void {
    this.dialog
      .open<DocumentUploadDialogComponent, undefined, boolean>(DocumentUploadDialogComponent)
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((uploaded) => {
        if (uploaded) {
          this.reload();
        }
      });
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .list({
        page: this.pageIndex(),
        per_page: this.perPage(),
        expiry: this.expiryFilter() || undefined,
      })
      .pipe(
        tap((page) => {
          if (!page) {
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          this.page.set(page);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(apiErrorMessage(error));
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

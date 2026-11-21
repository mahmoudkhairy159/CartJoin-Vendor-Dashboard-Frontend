import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { ListStatus } from '@shared/utils/list-page';
import { ShipmentLabel } from '../../models/shipment-label.model';
import { ShippingLabelsApiService } from '../../services/shipping-labels-api.service';
import { SHIPPING_LABEL_PERMISSIONS } from '../../shipping-labels.permissions';
import { UploadLabelDialogComponent, UploadLabelDialogData } from './upload-label-dialog.component';

/**
 * Embedded, unpaginated section on `shipment-detail` — labels always belong
 * to exactly one shipment, a small bounded set. `GET /shipments/{id}/labels`
 * answers a **plain array**, not `Paginated<T>` (confirmed against the
 * backend — its paginated wrapper class was abandoned because it crashed on
 * a plain Collection), so this renders through `app-data-table`'s `rows`
 * input, which is built for exactly this "complete, unpaginated row set"
 * case and never shows a pager.
 */
@Component({
  selector: 'app-shipment-label-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    HasPermissionDirective,
    ListPageComponent,
  ],
  templateUrl: './shipment-label-list.component.html',
})
export class ShipmentLabelListComponent implements OnInit {
  private readonly api = inject(ShippingLabelsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly shipmentId = input.required<number>();
  readonly labelCreated = output<void>();
  readonly permissionsMap = SHIPPING_LABEL_PERMISSIONS;

  readonly status = signal<ListStatus>('loading');
  readonly labels = signal<readonly ShipmentLabel[]>([]);
  /**
   * Whether a load has ever completed. `app-list-page` keys its "keep the
   * stale table, dimmed" behaviour off this, so re-uploading a label refreshes
   * in place instead of blanking the section back to a skeleton.
   */
  readonly loaded = signal(false);
  readonly errorMessage = signal('errors.generic');

  readonly columns = translatedComputed<readonly DataTableColumn<ShipmentLabel>[]>(() => [
    {
      key: 'provider',
      header: this.i18n.instant('shippingLabels.columns.provider'),
      cell: (row) =>
        `${row.provider?.name ?? '#' + row.provider_id}${row.is_test ? ' · ' + this.i18n.instant('shippingLabels.test.marker') : ''}`,
    },
    {
      key: 'tracking_number',
      header: this.i18n.instant('shippingLabels.columns.trackingNumber'),
      cell: (row) => row.tracking_number ?? this.i18n.instant('shippingLabels.emptyValue'),
    },
    { key: 'label_url', header: this.i18n.instant('shippingLabels.columns.label') },
    { key: 'created_at', header: this.i18n.instant('table.columns.createdAt') },
  ]);

  /**
   * `load()` reads the REQUIRED `shipmentId` input. Required inputs are not
   * bound yet while the constructor runs, so calling this from a field
   * initializer/constructor threw NG0950 ("Input is required but no value is
   * available yet"); `ngOnInit` is the first hook where the binding exists.
   */
  ngOnInit(): void {
    this.load();
  }

  reload(): void {
    this.load();
  }

  uploadLabel(): void {
    this.dialog
      .open<UploadLabelDialogComponent, UploadLabelDialogData, boolean>(
        UploadLabelDialogComponent,
        {
          data: { shipmentId: this.shipmentId() },
        },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          if (saved) {
            this.reload();
            this.labelCreated.emit();
          }
        },
        error: () => undefined,
      });
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .list(this.shipmentId())
      .pipe(
        tap((labels) => {
          this.labels.set(labels ?? []);
          this.loaded.set(true);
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

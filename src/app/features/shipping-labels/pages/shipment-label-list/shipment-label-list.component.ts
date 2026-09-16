import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableColumn, DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ShipmentLabel } from '../../models/shipment-label.model';
import { ShippingLabelsApiService } from '../../services/shipping-labels-api.service';
import { SHIPPING_LABEL_PERMISSIONS } from '../../shipping-labels.permissions';
import { UploadLabelDialogComponent, UploadLabelDialogData } from './upload-label-dialog.component';

type ListStatus = 'loading' | 'ready' | 'error';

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
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
  ],
  templateUrl: './shipment-label-list.component.html',
})
export class ShipmentLabelListComponent {
  private readonly api = inject(ShippingLabelsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly shipmentId = input.required<number>();
  readonly permissionsMap = SHIPPING_LABEL_PERMISSIONS;

  readonly status = signal<ListStatus>('loading');
  readonly labels = signal<readonly ShipmentLabel[]>([]);
  readonly errorMessage = signal('errors.generic');

  readonly columns = translatedComputed<readonly DataTableColumn<ShipmentLabel>[]>(() => [
    {
      key: 'provider',
      header: this.i18n.instant('shippingLabels.columns.provider'),
      cell: (row) => row.provider?.name ?? `#${row.provider_id}`,
    },
    {
      key: 'tracking_number',
      header: this.i18n.instant('shippingLabels.columns.trackingNumber'),
      cell: (row) => row.tracking_number ?? this.i18n.instant('shippingLabels.emptyValue'),
    },
    { key: 'label_url', header: this.i18n.instant('shippingLabels.columns.label') },
    { key: 'created_at', header: this.i18n.instant('table.columns.createdAt') },
  ]);

  constructor() {
    this.load();
  }

  reload(): void {
    this.load();
  }

  uploadLabel(): void {
    this.dialog
      .open<UploadLabelDialogComponent, UploadLabelDialogData, boolean>(UploadLabelDialogComponent, {
        data: { shipmentId: this.shipmentId() },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (saved) {
          this.reload();
        }
      });
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .list(this.shipmentId())
      .pipe(
        tap((labels) => {
          this.labels.set(labels ?? []);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

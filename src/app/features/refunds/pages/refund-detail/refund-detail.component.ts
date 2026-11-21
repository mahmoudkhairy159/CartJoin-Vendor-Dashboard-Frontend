import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { currencyCodeForRecord } from '@shared/utils/currency-code';
import { EntityReference } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { REFUND_PERMISSIONS } from '../../refunds.permissions';
import { Refund } from '../../models/refund.model';
import { RefundsApiService } from '../../services/refunds-api.service';
import { refundItemColumns, refundStatusLabels, refundStatusVariant } from '../refund-views';

/**
 * One refund, from this vendor's point of view.
 *
 * **`vendor_amount` is the number to trust — `amount` is the whole order's
 * refund, spanning every vendor on a multi-vendor order.** Both are shown,
 * but `vendor_amount` is the large, primary figure and `amount` renders only
 * as smaller secondary context explicitly labelled "order total (all
 * vendors)" so nobody mistakes it for their own payout.
 *
 * Pure read: no action on this page writes anything — there is no dispute
 * mechanism on this guard.
 */
@Component({
  selector: 'app-refund-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatCardModule,
    MoneyPipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './refund-detail.component.html',
  styleUrl: './refund-detail.component.scss',
})
export class RefundDetailComponent {
  private readonly api = inject(RefundsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissionsMap = REFUND_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly refund = signal<Refund | null>(null);
  readonly refundId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => refundStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('refunds.emptyValue'));

  readonly statusVariant = refundStatusVariant;

  readonly items = computed(() => this.refund()?.items ?? []);
  readonly itemColumns = translatedComputed(() => refundItemColumns(this.i18n));

  /** The refund's currency code, from the eager-loaded embed or the shared lookup. */
  readonly currencyCode = currencyCodeForRecord(this.refund);

  readonly orderReference = computed<EntityReference>(() => ({
    type: 'order',
    id: this.refund()?.order_id ?? null,
  }));

  readonly settledAt = computed(() =>
    formatBackendUtcDateTime(this.refund()?.settled_at ?? null, this.locale, 'long', this.dash()),
  );
  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(this.refund()?.created_at ?? null, this.locale, 'medium', this.dash()),
  );
  /** When the platform verified a failed refund never actually executed. */
  readonly verifiedNonExecutionAt = computed(() =>
    formatBackendUtcDateTime(
      this.refund()?.verified_non_execution_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.refundId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.refundId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/refunds']);
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .show(id)
      .pipe(
        tap((found) => {
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.refund.set(found);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(apiErrorMessage(error));
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

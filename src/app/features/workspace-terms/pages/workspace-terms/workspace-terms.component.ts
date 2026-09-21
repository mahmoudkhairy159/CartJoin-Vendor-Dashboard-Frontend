import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { InlineStateComponent } from '@shared/components/inline-state/inline-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { WorkspaceTerms, WorkspaceTermsPayoutAccount } from '../../models/workspace-terms.model';
import { WorkspaceTermsApiService } from '../../services/workspace-terms-api.service';

/**
 * Read-only "Workspace Terms" page — `GET settings/tenant-context`
 * (`Modules/Settings/routes/vendor-api.php`). Standalone feature rather than
 * a new tab on `vendor-profile` (that feature's ownership during this pass
 * was uncertain, per this task's cross-agent coordination note — see the
 * handoff report).
 */
@Component({
  selector: 'app-workspace-terms',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    ErrorStateComponent,
    InlineStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatCardComponent,
    StatusChipComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './workspace-terms.component.html',
  styleUrl: './workspace-terms.component.scss',
})
export class WorkspaceTermsComponent {
  private readonly api = inject(WorkspaceTermsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly terms = signal<WorkspaceTerms | null>(null);

  readonly dash = translatedComputed(() => this.i18n.instant('workspaceTerms.emptyValue'));

  /** Chip tone for the tenant-vendor relationship status; `status_label` is
   * already the display text, this only picks the color. The resource
   * exposes `status` as a plain string (not the generated int-backed
   * `TenantVendorStatus`), so the match is on the string content. */
  readonly statusVariant = computed<StatusChipVariant>(() => {
    // `status` is documented as a string but the API can also hand back the
    // backing int of `TenantVendorStatus`; normalize before matching so
    // neither shape throws.
    const value = String(this.terms()?.status_label ?? this.terms()?.status ?? '').toLowerCase();
    if (value.includes('approve')) {
      return 'success';
    }
    if (value.includes('suspend') || value.includes('reject')) {
      return 'danger';
    }
    if (value.includes('pending')) {
      return 'warning';
    }
    return 'neutral';
  });

  readonly booleanLabels = translatedComputed(() => ({
    1: this.i18n.instant('workspaceTerms.yes'),
    0: this.i18n.instant('workspaceTerms.no'),
  }));

  readonly verifiedLabels = translatedComputed(() => ({
    1: this.i18n.instant('workspaceTerms.verified'),
    0: this.i18n.instant('workspaceTerms.unverified'),
  }));

  readonly payoutAccounts = computed(() => this.terms()?.payout_accounts ?? []);

  readonly payoutColumns = translatedComputed<
    readonly DataTableColumn<WorkspaceTermsPayoutAccount>[]
  >(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), cell: (row) => String(row.id) },
    {
      key: 'provider',
      header: this.i18n.instant('workspaceTerms.payoutAccounts.columns.provider'),
    },
    {
      key: 'external_account_reference',
      header: this.i18n.instant('workspaceTerms.payoutAccounts.columns.reference'),
    },
    {
      key: 'is_verified',
      header: this.i18n.instant('workspaceTerms.payoutAccounts.columns.verified'),
      cell: (row) =>
        this.i18n.instant(
          row.is_verified ? 'workspaceTerms.verified' : 'workspaceTerms.unverified',
        ),
    },
  ]);

  constructor() {
    this.load();
  }

  reload(): void {
    this.load();
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .tenantContext()
      .pipe(
        tap((found) => {
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.terms.set(found);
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

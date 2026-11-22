import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { auditTime, filter, fromEvent, merge } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { ReferenceScope } from '@core/api/reference-scope.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableColumn, DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { InlineStateComponent } from '@shared/components/inline-state/inline-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { currencyCodeForRecord } from '@shared/utils/currency-code';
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
  private readonly document = inject(DOCUMENT);
  private readonly scope = inject(ReferenceScope).scope;
  private request = 0;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly terms = signal<WorkspaceTerms | null>(null);
  readonly currencyCode = currencyCodeForRecord(() => this.terms()?.tenant_terms ?? null);

  readonly dash = translatedComputed(() => this.i18n.instant('workspaceTerms.emptyValue'));

  readonly booleanLabels = translatedComputed(() => ({
    1: this.i18n.instant('workspaceTerms.yes'),
    0: this.i18n.instant('workspaceTerms.no'),
  }));

  readonly verifiedLabels = translatedComputed(() => ({
    1: this.i18n.instant('workspaceTerms.verified'),
    0: this.i18n.instant('workspaceTerms.unverified'),
  }));

  readonly payoutAccounts = computed(() => this.terms()?.payout_accounts ?? []);

  readonly payoutColumns = translatedComputed<readonly DataTableColumn<WorkspaceTermsPayoutAccount>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), cell: (row) => String(row.id) },
    { key: 'provider', header: this.i18n.instant('workspaceTerms.payoutAccounts.columns.provider') },
    {
      key: 'external_account_reference',
      header: this.i18n.instant('workspaceTerms.payoutAccounts.columns.reference'),
      cell: (row) =>
        row.external_account_reference_masked || (row.external_account_reference ? '••••' : this.dash()),
    },
    {
      key: 'is_verified',
      header: this.i18n.instant('workspaceTerms.payoutAccounts.columns.verified'),
      cell: (row) =>
        this.i18n.instant(row.is_verified ? 'workspaceTerms.verified' : 'workspaceTerms.unverified'),
    },
  ]);

  constructor() {
    this.load();
    if (this.document.defaultView) {
      merge(fromEvent(this.document.defaultView, 'focus'), fromEvent(this.document, 'visibilitychange')).pipe(
        auditTime(100),
        filter(() => this.document.visibilityState === 'visible' && this.status() === 'ready'),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(() => this.load(true));
    }
  }

  reload(): void {
    this.load();
  }

  private load(background = false): void {
    if (!background) this.status.set('loading');
    const scope = this.scope();
    const request = ++this.request;

    this.api
      .tenantContext()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (found) => {
          if (request !== this.request || scope !== this.scope()) return;
          if (!found) {
            this.terms.set(null);
            this.status.set('not-found');
            return;
          }
          this.terms.set(found);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (request !== this.request || scope !== this.scope()) return;
          if (error.statusCode === 404) {
            this.terms.set(null);
            this.status.set('not-found');
          } else if (!background) {
            this.loadError.set(apiErrorMessage(error));
            this.status.set('error');
          }
        },
      });
  }
}

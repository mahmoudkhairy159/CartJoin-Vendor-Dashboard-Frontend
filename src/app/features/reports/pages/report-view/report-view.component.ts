import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, timer } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  REPORT_DATE_PATTERN,
  REPORT_GRANULARITIES,
  REPORT_TYPES,
  ReportExportStatus,
  ReportGranularity,
  ReportPayload,
  ReportType,
  isReportType,
  isTerminalReportExportStatus,
  splitReportData,
} from '@domain/models/report.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { fieldError } from '@shared/forms/form-errors';
import { PageStatus } from '@shared/utils/page-status';
import { REPORT_PERMISSIONS } from '../../reports.permissions';
import { ReportsApiService } from '../../services/reports-api.service';

/** One generator table, resolved for `app-data-table`. */
interface ReportTableView {
  key: string;
  label: string;
  rows: readonly Record<string, unknown>[];
  columns: readonly DataTableColumn<Record<string, unknown>>[];
}

/** How often the export job is polled, and how long before giving up. */
const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 120000;

/**
 * One report at a time: pick the type and the period, read the snapshot.
 *
 * Ported near-verbatim from the tenant dashboard's own `report-view`, whose
 * doc comment explains the rationale for the bespoke polling and generic
 * rendering below — this screen has the same two backend facts on the vendor
 * guard.
 *
 * ⚠️ **Reports are precomputed.** The backend looks for an **exact**
 * `(granularity, from, to)` snapshot written by the scheduled job; anything
 * else answers `available: false` with HTTP 200. So the unavailable state is a
 * first-class outcome here, not an error — and the copy says the period has
 * not been generated rather than "no data", because the two are
 * indistinguishable in the response. This can still legitimately happen for a
 * newly-approved vendor even after the scheduled job has started running.
 *
 * ⚠️ **The payload's shape is per-type and undocumented.** Rather than declare
 * ten shapes it cannot verify, this screen renders what it is given: scalars as
 * metric cards, arrays of records as tables, and anything else through the JSON
 * viewer. A generator that grows a field shows it without a frontend change.
 *
 * The period rules are enforced client-side because the backend's `abort_unless`
 * answers a **bare 422 with no validation body** — there would be nothing to
 * map onto a field.
 *
 * The export is an async job with this module's own vocabulary (`ready`, not
 * `COMPLETED`), so it is polled here rather than through the shared
 * export-button.
 */
@Component({
  selector: 'app-report-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableComponent,
    DateFieldComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    JsonViewerComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './report-view.component.html',
  styleUrl: './report-view.component.scss',
})
export class ReportViewComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ReportsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissions = REPORT_PERMISSIONS;
  readonly types = REPORT_TYPES;
  readonly granularities = REPORT_GRANULARITIES;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ReportPayload | null>(null);

  readonly type = signal<ReportType>('revenue');
  readonly period = signal<ReportGranularity>('daily');

  /**
   * The period is a real form group, so its messages come from `fieldError`
   * and the shared `dateRangeValidator` instead of the one ad-hoc string this
   * screen used to set for every kind of bad range.
   *
   * The rules mirror `ReportController::period()`'s own `abort_unless`:
   * `preg_match('/^\d{4}-\d{2}-\d{2}$/')` per date and `$start <= $end` across
   * the pair — `allowEqual`, because a single-day period is legal and is the
   * default. They are enforced client-side because that `abort_unless` answers
   * a **bare 422 with no validation body**: there would be nothing to map onto
   * a field.
   *
   * Neither date carries the required asterisk: the backend defaults `from` to
   * today and `to` to `from`, so both are optional there. `Validators.required`
   * stays anyway because the *default only applies to an absent key* — this
   * screen always sends both, and an empty `from=` would fail the pattern and
   * come back as that same bodyless 422.
   */
  readonly rangeForm = this.fb.group(
    {
      from: this.fb.control(today(), [
        Validators.required,
        Validators.pattern(REPORT_DATE_PATTERN),
      ]),
      to: this.fb.control(today(), [Validators.required, Validators.pattern(REPORT_DATE_PATTERN)]),
    },
    { validators: dateRangeValidator('from', 'to', { allowEqual: true }) },
  );

  private readonly rangeValue = toSignal(this.rangeForm.valueChanges, {
    initialValue: this.rangeForm.getRawValue(),
  });

  readonly from = computed(() => this.rangeValue().from ?? '');
  readonly to = computed(() => this.rangeValue().to ?? '');

  /**
   * The ordering failure is a GROUP error — it belongs to neither date on its
   * own, so it stays the card-level alert rather than a field message. A
   * `FormGroup`'s error state is not reactive, hence the read of the value
   * signal to drive recomputation.
   */
  readonly rangeError = computed<string | null>(() => {
    const { from, to } = this.rangeValue();
    return from && to && this.rangeForm.hasError('dateRange') ? 'validation.dateRange' : null;
  });

  readonly exportStatus = signal<ReportExportStatus | null>(null);
  readonly exporting = signal(false);
  private poll: Subscription | null = null;

  readonly typeLabels = translatedComputed<Record<string, string>>(() =>
    Object.fromEntries(REPORT_TYPES.map((key) => [key, this.i18n.instant(`reports.types.${key}`)])),
  );
  readonly granularityLabels = translatedComputed<Record<string, string>>(() =>
    Object.fromEntries(
      REPORT_GRANULARITIES.map((key) => [key, this.i18n.instant(`reports.periods.${key}`)]),
    ),
  );
  readonly dash = translatedComputed(() => this.i18n.instant('reports.emptyValue'));

  readonly available = computed(() => this.record()?.available === true);
  readonly unavailableReason = computed(() => this.record()?.reason ?? null);

  private readonly split = computed(() => splitReportData(this.record()?.data));
  readonly metrics = computed(() => this.split().metrics);
  readonly tables = computed(() => this.split().tables);
  readonly rest = computed(() => this.split().rest);

  /**
   * Each generator table, pre-resolved into the shape `app-data-table` takes:
   * a stable `DataTableColumn[]` built once per payload/language rather than
   * rebuilt on every change-detection pass, and its own translated label.
   */
  readonly tableViews = translatedComputed<readonly ReportTableView[]>(() =>
    this.tables().map((table) => ({
      key: table.key,
      label: this.metricLabel(table.key),
      rows: table.rows,
      columns: table.columns.map((column) => ({
        key: column,
        header: this.metricLabel(column),
        cell: (row: Record<string, unknown>) => this.cellValue(row, column),
      })),
    })),
  );

  /** Ready only once the job says so; the URL is absent until then. */
  readonly downloadUrl = computed(() => {
    const status = this.exportStatus();
    return status?.status === 'ready' ? (status.download_url ?? null) : null;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const requested = params.get('type');
      // An unknown type is not an error server-side — it answers
      // `available: false` — so it is normalised here instead.
      this.type.set(requested && isReportType(requested) ? requested : 'revenue');
      this.reload();
    });

    // The dates are controls now, so re-reading on change is a subscription
    // rather than two setter methods.
    this.rangeForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.destroyRef.onDestroy(() => this.poll?.unsubscribe());
  }

  selectType(type: ReportType): void {
    // The type lives in the URL so a report is shareable.
    void this.router.navigate(['/reports', type]);
  }

  setPeriod(period: ReportGranularity): void {
    this.period.set(period);
    this.reload();
  }

  fromError(): string | null {
    return fieldError(this.rangeForm.controls.from);
  }

  toError(): string | null {
    return fieldError(this.rangeForm.controls.to);
  }

  reload(): void {
    // A backwards range used to be silently clamped forward on `from`; it is
    // now reported, because `dateRangeValidator` gives the reader a message
    // instead of moving the date they just picked.
    if (this.rangeForm.invalid) {
      this.rangeForm.markAllAsTouched();
      this.status.set('ready');
      this.record.set(null);
      return;
    }

    this.status.set('loading');

    this.api
      .read(this.type(), { period: this.period(), from: this.from(), to: this.to() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (payload) => {
          this.record.set(payload ?? null);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(apiErrorMessage(error));
          this.status.set('error');
        },
      });
  }

  /**
   * A generator key (`paid_total`, `payment_count`) as a user-facing label.
   *
   * The keys are the backend's own and the union across ten report types is
   * open-ended, so this is a translated dictionary with the humanised key as a
   * **fallback only**: a key present in `reports.metrics.*` renders in the
   * reader's language, and one that is not yet catalogued degrades to
   * `paid total` instead of showing a raw identifier — which is what every
   * key did before, in English, in both locales.
   *
   * `instant()` answers the key itself when it is missing, which is how the
   * fallback is detected.
   */
  metricLabel(key: string): string {
    const translationKey = `reports.metrics.${key}`;
    const translated = this.i18n.instant(translationKey);
    return translated === translationKey ? key.replace(/_/g, ' ') : translated;
  }

  formatValue(value: string | number | boolean | null): string {
    if (value === null || value === '') {
      return this.dash();
    }
    if (typeof value === 'boolean') {
      return this.i18n.instant(value ? 'status.active' : 'status.inactive');
    }
    // Money arrives as a decimal string and is shown verbatim: parsing it to a
    // number would lose precision.
    return String(value);
  }

  cellValue(row: Record<string, unknown>, column: string): string {
    const value = row[column];
    if (value === null || value === undefined || value === '') {
      return this.dash();
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }

  /** Queues an export of exactly what is on screen, then polls for it. */
  startExport(): void {
    if (this.exporting() || this.rangeForm.invalid) {
      return;
    }

    this.exporting.set(true);
    this.exportStatus.set(null);

    this.api
      .startExport(this.type(), { period: this.period(), from: this.from(), to: this.to() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dispatch) => {
          if (!dispatch?.job_id) {
            this.exporting.set(false);
            this.toast.error('errors.generic');
            return;
          }
          this.watch(dispatch.job_id);
        },
        error: (error: ApiError) => {
          this.exporting.set(false);
          this.toast.error(apiErrorMessage(error));
        },
      });
  }

  /**
   * Polls until the job reports a terminal status, or until the timeout.
   *
   * The job is matched to the calling actor server-side, so a 404 here means
   * the job is gone (the cache entry lives a day) rather than forbidden.
   */
  private watch(jobId: string): void {
    this.poll?.unsubscribe();
    const startedAt = Date.now();

    this.poll = timer(0, POLL_INTERVAL_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
          this.stopPolling();
          this.toast.error('reports.export.timeout');
          return;
        }

        this.api
          .exportStatus(jobId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (status) => {
              this.exportStatus.set(status ?? null);

              if (!isTerminalReportExportStatus(status?.status)) {
                return;
              }

              this.stopPolling();
              if (status?.status === 'ready') {
                this.toast.success('reports.export.ready');
              } else {
                this.toast.error('reports.export.failed');
              }
            },
            error: (error: ApiError) => {
              this.stopPolling();
              this.toast.error(error.statusCode === 404 ? 'reports.export.expired' : error.message);
            },
          });
      });
  }

  private stopPolling(): void {
    this.poll?.unsubscribe();
    this.poll = null;
    this.exporting.set(false);
  }
}

/**
 * Today in the reader's OWN timezone.
 *
 * `toISOString()` is UTC, so for anyone behind UTC the default period was
 * tomorrow's date for part of their day — and a report is looked up by an
 * exact `(granularity, from, to)` snapshot, so the page opened on a period
 * that could not possibly have been generated yet and reported it as
 * unavailable.
 */
function today(): string {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

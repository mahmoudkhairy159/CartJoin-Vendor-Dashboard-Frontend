import { RouterLink } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, TimeoutError, exhaustMap, map, merge, timeout, timer } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  REPORT_GRANULARITIES,
  REPORT_TYPES,
  ReportExportStatus,
  ReportGranularity,
  ReportPayload,
  ReportType,
  isReportType,
  isTerminalReportExportStatus,
  isValidReportRange,
  splitReportData,
} from '@domain/models/report.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { DateRangeComponent } from '@shared/components/date-range/date-range.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { PageStatus } from '@shared/utils/page-status';
import { revenueSnapshot } from '../../revenue-snapshot';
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
/** Every single request (enqueue, status, download) is bounded by this. */
const REQUEST_TIMEOUT_MS = 15_000;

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
 * export-button. The finished artifact is fetched by **job id** on the fixed
 * authenticated download path — the status payload has no URL to follow.
 *
 * ⚠️ **The workspace is a signal, not a route.** The bespoke report screens
 * reset on `effect(activeTenantId)` rather than trusting the header's router
 * hop, and so does this one: a workspace switch cancels any poll/download,
 * clears the export UI, and re-reads the snapshot under the new workspace, so
 * an artifact queued under workspace A can never be offered while operating
 * workspace B (the server would 404 it anyway — this makes the UI honest).
 */
@Component({
  selector: 'app-report-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    FormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableComponent,
    DataTableCellDirective,
    DateFieldComponent,
    DateRangeComponent,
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
  readonly signedRevenue = ['net_revenue', 'net_external'] as const;
  readonly revenueDetails = ['gross_by_provider', 'refunded_by_rail'] as const;

  private readonly api = inject(ReportsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly workspace = inject(WorkspaceStore);

  readonly permissions = REPORT_PERMISSIONS;
  readonly types = REPORT_TYPES;
  readonly granularities = REPORT_GRANULARITIES;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly rangeError = signal<string | null>(null);
  readonly record = signal<ReportPayload | null>(null);

  readonly type = signal<ReportType>('revenue');
  readonly period = signal<ReportGranularity>('daily');
  readonly from = signal(today());
  readonly to = signal(today());

  readonly exportStatus = signal<ReportExportStatus | null>(null);
  readonly exporting = signal(false);
  readonly downloading = signal(false);
  /** The queued job's id — the artifact is addressed by it, never by a URL. */
  readonly exportJobId = signal<string | null>(null);
  private snapshotRequest: Subscription | null = null;
  private poll: Subscription | null = null;
  private enqueueRequest: Subscription | null = null;
  private downloadRequest: Subscription | null = null;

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

  private readonly split = computed(() => {
    const data = this.record()?.data;
    return splitReportData(this.type() === 'revenue' && data ? revenueSnapshot(data) : data);
  });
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

  /** Ready only once the job says so; the artifact is fetched by job id then. */
  readonly exportReady = computed(() => {
    const status = this.exportStatus();
    return status?.status === 'ready' && this.exportJobId() !== null;
  });

  /** A failed job's server reason, mapped to copy when we have it. */
  readonly failureMessage = computed(() => {
    const status = this.exportStatus();
    if (status?.status !== 'failed') {
      return null;
    }
    const reason = status.reason;
    return reason ? `reports.export.reason.${reason}` : 'reports.export.failed';
  });

  constructor() {
    let routeType: string | null = null;
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const requested = params.get('type');
      routeType = requested;
      this.applyQueryParams(this.route.snapshot.queryParamMap);
      // An unknown type is not an error server-side — it answers
      // `available: false` — so it is normalised here instead.
      this.type.set(requested && isReportType(requested) ? requested : 'revenue');
      // A new report means the previous export job is irrelevant; leaving it
      // on screen would offer a download of a different report's data.
      this.resetExport();
      this.reload();
    });

    // The route subscription loads the initial workspace. React only when it changes.
    let previousTenantId = this.workspace.activeTenantId();
    effect(() => {
      const tenantId = this.workspace.activeTenantId();
      if (tenantId === previousTenantId) return;
      previousTenantId = tenantId;
      untracked(() => {
        this.resetExport();
        this.record.set(null);
        if (tenantId !== null) {
          this.reload();
        } else {
          this.cancelSnapshotRead();
          this.status.set('ready');
        }
      });
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      // On a type change the path subscription reads the new query parameters.
      if (this.route.snapshot.paramMap.get('type') === routeType && this.applyQueryParams(params)) {
        this.resetExport();
        this.reload();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.cancelSnapshotRead();
      this.enqueueRequest?.unsubscribe();
      this.poll?.unsubscribe();
      this.downloadRequest?.unsubscribe();
    });
  }

  selectType(type: ReportType): void {
    // The type lives in the URL so a report is shareable.
    void this.router.navigate(['/reports', type], { queryParamsHandling: 'preserve' });
  }

  setPeriod(period: ReportGranularity): void {
    this.period.set(period);
    // The queued export froze the previous period at enqueue; keeping its
    // ready state on screen would offer one period's file under another's
    // controls. Reset instead of presenting a stale artifact.
    this.updateFilters();
  }

  setFrom(value: string): void {
    this.from.set(value);
    // The server defaults `to` to `from`; keeping them in step avoids an
    // accidental backwards range, which is a 422.
    if (this.to() < value) {
      this.to.set(value);
    }
    this.updateFilters();
  }

  setTo(value: string): void {
    this.to.set(value);
    this.updateFilters();
  }

  private applyQueryParams(params: ParamMap): boolean {
    const requestedPeriod = params.get('period');
    const period = REPORT_GRANULARITIES.find((value) => value === requestedPeriod) ?? 'daily';
    const from = params.get('from') ?? today();
    const to = params.get('to') ?? from;
    if (this.period() === period && this.from() === from && this.to() === to) {
      return false;
    }

    this.period.set(period);
    this.from.set(from);
    this.to.set(to);
    return true;
  }

  private updateFilters(): void {
    this.resetExport();
    this.reload();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { period: this.period(), from: this.from(), to: this.to() },
      queryParamsHandling: 'merge',
    });
  }

  reload(): void {
    this.cancelSnapshotRead();

    const tenantId = this.workspace.activeTenantId();
    if (tenantId === null) {
      this.record.set(null);
      this.status.set('ready');
      return;
    }

    // `abort_unless` answers a bare 422 with no body, so the rules are checked
    // here to produce a message worth reading.
    if (!isValidReportRange(this.from(), this.to())) {
      this.rangeError.set('reports.errors.range');
      this.status.set('ready');
      this.record.set(null);
      return;
    }

    this.rangeError.set(null);
    this.status.set('loading');

    this.errorMessage.set('errors.generic');
    this.snapshotRequest = this.api
      .read(this.type(), { period: this.period(), from: this.from(), to: this.to() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (payload) => {
          if (this.workspace.activeTenantId() !== tenantId) return;
          this.record.set(payload ?? null);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (this.workspace.activeTenantId() !== tenantId) return;
          this.errorMessage.set(apiErrorMessage(error));
          this.status.set('error');
        },
      });
  }

  private cancelSnapshotRead(): void {
    this.snapshotRequest?.unsubscribe();
    this.snapshotRequest = null;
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
    if (this.exporting() || !isValidReportRange(this.from(), this.to())) {
      return;
    }

    // A retry is a reset too: whatever older enqueue/poll/download is still in
    // flight must not deliver into the new attempt's state.
    this.resetExport();
    this.exporting.set(true);

    this.enqueueRequest = this.api
      .startExport(this.type(), { period: this.period(), from: this.from(), to: this.to() })
      .pipe(timeout(REQUEST_TIMEOUT_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dispatch) => {
          if (!dispatch?.job_id) {
            this.exporting.set(false);
            this.toast.error('errors.generic');
            return;
          }
          this.exportJobId.set(dispatch.job_id);
          this.watch(dispatch.job_id);
        },
        error: (error: ApiError | TimeoutError) => {
          this.exporting.set(false);
          this.toast.error(
            error instanceof TimeoutError ? 'reports.export.timeout' : error.message,
          );
        },
      });
  }

  /**
   * Fetches the finished artifact by job id on the fixed authenticated path —
   * the status payload never names a URL and none is ever rendered as an
   * anchor. A 404 (expired, another actor's job, or a job queued under a
   * different workspace) offers re-run, not a retry.
   */
  downloadExport(): void {
    const jobId = this.exportJobId();
    if (!jobId || !this.exportReady() || this.downloading()) {
      return;
    }

    this.downloading.set(true);
    this.downloadRequest = this.api
      .download(jobId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.downloading.set(false);
          downloadBlob(blob, `${this.type()}_${jobId}.json`, this.document);
        },
        error: (error: ApiError) => {
          this.downloading.set(false);
          // A dead artifact is the same story as a dead job: re-run, never
          // retry the link.
          this.exportStatus.set(null);
          this.exportJobId.set(null);
          this.toast.error(error.statusCode === 404 ? 'reports.export.expired' : error.message);
        },
      });
  }

  /** Cancels any enqueue/poll/download and clears the artifact from the screen. */
  private resetExport(): void {
    this.enqueueRequest?.unsubscribe();
    this.enqueueRequest = null;
    this.poll?.unsubscribe();
    this.poll = null;
    this.downloadRequest?.unsubscribe();
    this.downloadRequest = null;
    this.exporting.set(false);
    this.downloading.set(false);
    this.exportStatus.set(null);
    this.exportJobId.set(null);
  }

  /**
   * Polls until the job reports a terminal status, or until the timeout.
   *
   * The job is matched to the calling actor and its queued workspace
   * server-side, so a 404 here means the job is gone (expired, another
   * vendor's id, or queued under a different workspace) rather than forbidden.
   *
   * Status requests are **flattened, never overlapped**: a slow response is
   * not abandoned-and-refired every tick (which would stack open requests),
   * each request is bounded by its own timeout, and an absolute deadline ends
   * the whole poll even when every individual request keeps almost answering.
   * The single outer subscription owns the active request, so a reset aborts
   * it along with the timer.
   */
  private watch(jobId: string): void {
    this.poll?.unsubscribe();
    const requests = timer(0, POLL_INTERVAL_MS).pipe(
      exhaustMap(() => this.api.exportStatus(jobId).pipe(timeout(REQUEST_TIMEOUT_MS))),
    );
    const deadline = timer(POLL_TIMEOUT_MS).pipe(map(() => null));
    this.poll = merge(requests, deadline)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => {
          if (!status) {
            this.stopPolling();
            this.toast.error('reports.export.timeout');
            return;
          }
          this.exportStatus.set(status);

          if (!isTerminalReportExportStatus(status.status)) {
            return;
          }

          this.stopPolling();
          if (status.status === 'ready') {
            this.toast.success('reports.export.ready');
            if (this.type() === 'coupons' || this.type() === 'profit') {
              this.reload();
            }
          } else {
            this.toast.error(
              status.reason ? `reports.export.reason.${status.reason}` : 'reports.export.failed',
            );
          }
        },
        error: (error: ApiError | TimeoutError) => {
          this.stopPolling();
          this.toast.error(
            error instanceof TimeoutError
              ? 'reports.export.timeout'
              : error.statusCode === 404
                ? 'reports.export.expired'
                : error.message,
          );
        },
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

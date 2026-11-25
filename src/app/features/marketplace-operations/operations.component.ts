import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize } from 'rxjs';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { I18nService } from '@core/i18n/i18n.service';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ServiceCaseResponseIntent } from '@domain/enums/service-case-response-intent';
import { ServiceCaseStatus, ServiceCaseStatusValues } from '@domain/enums/service-case-status';
import { CurrentPolicy, OperationsApiService } from './operations-api.service';
import { productReviewActionLabel } from '@features/products/models/product-review.model';
import {
  OperationsPage,
  OperationsSummary,
  QueueItem,
  QueueKey,
  ServiceCase,
  ServicePolicy,
} from './operations.models';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';

@Component({
  selector: 'app-marketplace-operations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    LoadingBlockComponent,
    PaginatorComponent,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    TranslatePipe,
    HasPermissionDirective,
    LocalDateTimePipe,
    EntityLinkComponent,
  ],
  templateUrl: './operations.component.html',
  styleUrl: './operations.component.scss',
})
export class OperationsComponent {
  private readonly api = inject(OperationsApiService);
  private readonly destroy = inject(DestroyRef);
  readonly i18n = inject(I18nService);
  readonly summary = signal<OperationsSummary | null>(null);
  readonly summarySettled = signal(false);
  readonly cases = signal<OperationsPage<ServiceCase> | null>(null);
  readonly selected = signal<ServiceCase | null>(null);
  readonly currentPolicy = signal<CurrentPolicy | null>(null);
  readonly previousPolicies = signal<ServicePolicy[]>([]);
  readonly queue = signal<OperationsPage<QueueItem> | null>(null);
  readonly loading = signal(false);
  readonly queueLoading = signal(false);
  readonly detailLoading = signal(false);
  readonly policyLoading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly validation = signal<string[]>([]);
  readonly conflict = signal(false);
  readonly saved = signal(false);
  readonly tab = signal<'cases' | 'queues' | 'policies'>('cases');
  readonly sections = ['cases', 'queues', 'policies'] as const;
  readonly status = ServiceCaseStatus;
  readonly statusValues = ServiceCaseStatusValues;
  readonly responseIntent = ServiceCaseResponseIntent;
  readonly queueKeys: QueueKey[] = [
    'late-dispatch',
    'fulfillment-attention',
    'delivery-attention',
    'document-expiry',
    'required-evidence',
    'participation',
    'offers-under-review',
    'publication-corrections',
    'open-returns',
    'payout-exceptions',
  ];
  page = 1;
  queueKey: QueueKey = 'late-dispatch';
  readonly publicationLabel = productReviewActionLabel;
  filterStatus: ServiceCaseStatus | undefined;
  search = '';
  message = '';
  intent: ServiceCaseResponseIntent | null = null;
  readPolicy = false;
  private listVersion = 0;
  private detailVersion = 0;
  private queueVersion = 0;
  private policyVersion = 0;
  private responseKey: { body: string; key: string } | null = null;

  constructor() {
    this.loadCases();
    this.loadSummary();
  }
  hasUnsavedChanges(): boolean {
    return this.busy() || this.message.trim().length > 0;
  }
  loadSummary(): void {
    this.api
      .summary()
      .pipe(finalize(() => this.summarySettled.set(true)), takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => this.summary.set(data ?? null),
        error: (error: ApiError) => this.fail(error),
      });
  }
  loadCases(page = this.page, perPage = this.cases()?.pagination.per_page): void {
    this.page = page;
    const version = ++this.listVersion;
    this.loading.set(true);
    this.api
      .cases(page, this.filterStatus, this.search, perPage)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.listVersion) return;
          this.cases.set(data ?? null);
          this.loading.set(false);
        },
        error: (error: ApiError) => {
          if (version !== this.listVersion) return;
          this.loading.set(false);
          this.fail(error);
        },
      });
  }
  selectTab(tab: 'cases' | 'queues' | 'policies'): void {
    if (this.busy()) return;
    this.tab.set(tab);
    this.clearFeedback();
    if (tab === 'queues') this.loadQueue();
    if (tab === 'policies') this.loadPolicy();
  }
  selectCase(id: number, preserveDraft = false): void {
    if (this.busy() || (!preserveDraft && this.message.trim())) return;
    const message = preserveDraft ? this.message : '';
    const version = ++this.detailVersion;
    this.detailLoading.set(true);
    if (!preserveDraft) this.selected.set(null);
    this.clearFeedback();
    this.api
      .detail(id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.detailVersion) return;
          this.selected.set(data ?? null);
          this.detailLoading.set(false);
          this.message = message;
          this.intent = null;
        },
        error: (error: ApiError) => {
          if (version !== this.detailVersion) return;
          this.detailLoading.set(false);
          this.message = message;
          this.fail(error);
        },
      });
  }
  canReply(): boolean {
    const value = this.selected()?.status;
    return (
      value === ServiceCaseStatus.OPEN ||
      value === ServiceCaseStatus.RESPONSE_RECEIVED ||
      value === ServiceCaseStatus.WARNING
    );
  }
  discardReply(): void {
    if (this.busy()) return;
    this.message = '';
    this.intent = null;
    this.responseKey = null;
  }
  respond(): void {
    const current = this.selected();
    if (
      !current ||
      this.busy() ||
      this.detailLoading() ||
      this.message.trim().length < 10 ||
      !this.intent
    )
      return;
    if (this.intent === ServiceCaseResponseIntent.APPEAL ? !current.can_appeal : !this.canReply())
      return;
    const command = {
      expected_revision: current.revision,
      message: this.message.trim(),
      intent: this.intent,
    };
    const body = JSON.stringify({ caseId: current.id, ...command });
    const replay =
      this.responseKey?.body === body ? this.responseKey : { body, key: crypto.randomUUID() };
    this.responseKey = replay;
    this.perform(
      this.api.respond(current.id, { ...command, idempotency_key: replay.key }),
      (data) => {
        this.selected.set(data);
        this.message = '';
        this.intent = null;
        this.responseKey = null;
        this.loadCases();
        this.loadSummary();
      },
    );
  }
  olderEvents(): void {
    const current = this.selected();
    if (!current?.history_before_id || this.busy()) return;
    this.perform(
      this.api.events(current.id, current.history_before_id),
      (data) => {
        if (this.selected()?.id === current.id)
          this.selected.set({
            ...current,
            events: [...data.items].reverse().concat(current.events ?? []),
            history_before_id: data.next_before_id,
          });
      },
      false,
    );
  }
  loadPolicy(): void {
    const version = ++this.policyVersion;
    this.policyLoading.set(true);
    this.readPolicy = false;
    this.api
      .currentPolicy()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.policyVersion) return;
          this.currentPolicy.set(data ?? null);
          this.policyLoading.set(false);
        },
        error: (error: ApiError) => {
          if (version !== this.policyVersion) return;
          this.policyLoading.set(false);
          this.fail(error);
        },
      });
  }
  accept(): void {
    const current = this.currentPolicy();
    if (
      !current?.policy ||
      current.acceptance ||
      !this.readPolicy ||
      this.policyLoading() ||
      this.busy()
    )
      return;
    this.perform(this.api.accept(current.policy), () => {
      this.readPolicy = false;
      this.loadPolicy();
    });
  }
  loadPolicyHistory(): void {
    this.api
      .policies()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => this.previousPolicies.set(data ?? []),
        error: (error: ApiError) => this.fail(error),
      });
  }
  selectQueue(key: QueueKey): void {
    if (this.queueKey === key) return;
    const perPage = this.queue()?.pagination.per_page;
    this.queueKey = key;
    this.queue.set(null);
    this.loadQueue(1, perPage);
  }

  loadQueue(
    page = this.queue()?.pagination.current_page ?? 1,
    perPage = this.queue()?.pagination.per_page,
  ): void {
    const version = ++this.queueVersion;
    this.queueLoading.set(true);
    this.api
      .queue(this.queueKey, page, perPage)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          if (version !== this.queueVersion) return;
          this.queue.set(data ?? null);
          this.queueLoading.set(false);
        },
        error: (error: ApiError) => {
          if (version !== this.queueVersion) return;
          this.queueLoading.set(false);
          this.fail(error);
        },
      });
  }
  private perform<T>(
    request: Observable<T | undefined>,
    apply: (data: T) => void,
    saved = true,
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.clearFeedback();
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (data) => {
        this.busy.set(false);
        if (!data) {
          this.error.set('operations.error');
          return;
        }
        apply(data);
        this.saved.set(saved);
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.fail(error);
      },
    });
  }
  private clearFeedback(): void {
    this.error.set('');
    this.validation.set([]);
    this.conflict.set(false);
    this.saved.set(false);
  }
  private fail(error: ApiError): void {
    this.error.set(error.message || 'operations.error');
    this.conflict.set(error.statusCode === 409);
    this.validation.set(
      Object.entries(error.errors ?? {})
        .filter(([field]) => field !== 'code')
        .flatMap(([, values]) => values)
        .filter((value): value is string => typeof value === 'string'),
    );
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, finalize, map } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { apiErrorMessage } from '@core/api/api-error-message';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { EntityReference } from '@shared/utils/entity-destinations';
import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { ReturnStatus } from '@domain/enums/return-status';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  LaravelValidationErrors,
  clearApiErrors,
  fieldError,
  mapLaravelErrorsToForm,
} from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { RETURN_PERMISSIONS } from '../../returns.permissions';
import { InspectReturnItemPayload, OrderReturn, ReturnItem } from '../../models/return.model';
import { ReturnsApiService } from '../../services/returns-api.service';
import {
  returnConditionOptions,
  returnConditionLabels,
  returnInspectColumns,
  returnItemColumns,
  returnRecommendationOptions,
  returnStatusLabels,
  returnStatusVariant,
} from '../return-views';

/** `''` stands for "not set" — the field is nullable, mat-select needs a scalar. */
type TriState = '' | 'true' | 'false';

type InspectionField = 'condition' | 'restock' | 'vendor_recommendation' | 'inspection_notes';

interface InspectItemControls {
  return_item_id: FormControl<number>;
  condition: FormControl<ReturnItemCondition | ''>;
  restock: FormControl<TriState>;
  vendor_recommendation: FormControl<VendorReturnRecommendation | ''>;
  inspection_notes: FormControl<string>;
}

interface ReturnScope {
  returnId: number;
  tenantId: number;
  vendorId: number;
  actorId: number;
}

/**
 * One return, from this vendor's point of view.
 *
 * **Advisory only.** The inspection form below never changes the return's own
 * status chip — that is Tenant-Admin-only. Submitting records this vendor's
 * condition/recommendation/notes on their own lines for the Tenant Admin to
 * read when deciding the return's fate.
 *
 * **No customer PII anywhere** — no email, no phone, no customer-authored
 * reason or notes. There is nothing to fall back to, so none is rendered.
 */
@Component({
  selector: 'app-return-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  templateUrl: './return-detail.component.html',
  styleUrl: './return-detail.component.scss',
})
export class ReturnDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ReturnsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly workspace = inject(WorkspaceStore);
  private readonly confirm = createConfirmAction();
  private readonly reloadVersion = signal(0);
  private readonly activeScope = computed<ReturnScope | null>(() => {
    const returnId = this.returnId();
    const tenantId = this.workspace.activeTenantId();
    const actor = this.session.vendorAdmin();
    return returnId &&
      tenantId &&
      actor?.vendor_id &&
      this.permissions.has(actor.role, RETURN_PERMISSIONS.show)
      ? { returnId, tenantId, vendorId: actor.vendor_id, actorId: actor.id }
      : null;
  });
  private readonly loaded = signal<{ scope: ReturnScope; record: OrderReturn } | null>(null);

  readonly permissionsMap = RETURN_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly orderReturn = computed(() => {
    const loaded = this.loaded();
    return loaded?.scope === this.activeScope() ? (loaded?.record ?? null) : null;
  });
  readonly returnId = toSignal(
    this.route.paramMap.pipe(map((params) => numericRouteId(params.get('id')))),
  );

  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly conditionLabels = translatedComputed(() => returnConditionLabels(this.i18n));
  readonly conditionOptions = translatedComputed(() => returnConditionOptions(this.i18n));
  readonly recommendationOptions = translatedComputed(() => returnRecommendationOptions(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('returns.emptyValue'));

  readonly statusVariant = returnStatusVariant;

  readonly items = computed(() => this.orderReturn()?.items ?? []);
  readonly itemColumns = translatedComputed(() => returnItemColumns(this.i18n));
  readonly inspectColumns = translatedComputed(() => returnInspectColumns(this.i18n));

  /**
   * The inspection form's own failure banner.
   *
   * The submit used to hand `onError: () => false` to `confirm.run`, so a
   * rejected inspection produced a transient toast and nothing else: a 422 on
   * `items.N.<field>` never reached the control it belongs to, and by the time
   * the operator looked back at the grid there was no message left anywhere.
   */
  readonly inspectError = signal<string | null>(null);

  /**
   * `return_item_id` -> that line's own `FormGroup`. The grid's cell
   * templates bind this directly rather than using `formGroupName`, which
   * would resolve lexically to the outer form (see the template comment).
   */
  private readonly itemGroups = signal<ReadonlyMap<number, FormGroup<InspectItemControls>>>(
    new Map(),
  );

  readonly orderReference = computed<EntityReference>(() => ({
    type: 'order',
    id: this.orderReturn()?.order_id ?? null,
  }));

  /**
   * The order's human number, falling back to "#id" when the `order` embed is
   * absent (the resource gates it with whenLoaded).
   */
  readonly orderLabel = computed(() => {
    const record = this.orderReturn();
    return record ? (record.order?.order_number ?? `#${record.order_id}`) : '';
  });

  /**
   * Two keys, not one: the existing `orderSubtitle` hardcodes a `#` prefix
   * that reads wrong against a real order number ("Order #ORD-7"), so a
   * resolved number uses `orderSubtitleNamed` and only the id fallback keeps
   * the `#`.
   */
  readonly orderSubtitle = translatedComputed(() => {
    const record = this.orderReturn();
    if (!record) {
      return '';
    }

    return record.order?.order_number
      ? this.i18n.instant('returns.detail.orderSubtitleNamed', {
          orderNumber: record.order.order_number,
        })
      : this.i18n.instant('returns.detail.orderSubtitle', { orderId: record.order_id });
  });

  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(
      this.orderReturn()?.created_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );
  readonly approvedAt = computed(() =>
    formatBackendUtcDateTime(
      this.orderReturn()?.approved_at ?? null,
      this.locale,
      'medium',
      this.dash(),
    ),
  );
  readonly receivedAt = computed(() =>
    formatBackendUtcDateTime(
      this.orderReturn()?.received_at ?? null,
      this.locale,
      'medium',
      this.dash(),
    ),
  );

  /**
   * Inspection is offered only when the backend would accept it: the
   * permission AND a return status of PENDING or APPROVED
   * (`ReturnService::recordVendorInspection` rejects everything else — a
   * REFUNDED/EXPIRED/CANCELLED return renders the read-only line table
   * instead of a form that can only end in a 422).
   */
  readonly canInspect = computed(() => {
    const status = this.orderReturn()?.status;
    return (
      this.permissions.has(this.session.vendorAdmin()?.role, RETURN_PERMISSIONS.inspect) &&
      (status === ReturnStatus.PENDING || status === ReturnStatus.APPROVED)
    );
  });

  /**
   * True while the inspect POST is in flight — the submit button spins and
   * locks so a double click cannot open a second confirm (or second POST)
   * while the first request is still running.
   */
  readonly submitting = signal(false);

  readonly inspectForm = this.fb.group({
    items: this.fb.array<FormGroup<InspectItemControls>>([]),
  });

  get itemForms(): FormArray<FormGroup<InspectItemControls>> {
    return this.inspectForm.controls.items;
  }

  constructor() {
    effect((onCleanup) => {
      const scope = this.activeScope();
      this.reloadVersion();
      this.loaded.set(null);
      this.inspectError.set(null);
      if (!scope) {
        this.status.set('not-found');
        return;
      }
      this.status.set('loading');
      const read = this.api.show(scope.returnId).subscribe({
        next: (record) => {
          if (scope !== this.activeScope()) return;
          if (record?.tenant_id !== scope.tenantId || record.id !== scope.returnId) {
            this.status.set('not-found');
            return;
          }
          this.loaded.set({ scope, record });
          this.buildForm(record.items ?? []);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (scope !== this.activeScope()) return;
          this.loadError.set(apiErrorMessage(error));
          this.status.set(error.statusCode === 404 ? 'not-found' : 'error');
        },
      });
      onCleanup(() => read.unsubscribe());
    });
  }

  reload(): void {
    this.reloadVersion.update((version) => version + 1);
  }

  backToList(): void {
    void this.router.navigate(['/returns']);
  }

  statusText(status: number): string {
    return this.statusLabels()[status] ?? String(status);
  }

  /**
   * The product that was returned, falling back to the bare order-line id.
   *
   * `product_name`/`variant_name` are the immutable checkout snapshot on
   * `order_items`, resolved through the vendor-scoped `items.orderItem`
   * eager-load — so this stays readable even after the product is deleted.
   * Before that embed existed every line here read "#4711".
   */
  itemLabel(item: ReturnItem): string {
    if (item.product_name) {
      return item.variant_name ? `${item.product_name} — ${item.variant_name}` : item.product_name;
    }

    return this.i18n.instant('returns.detail.itemLabel', { orderItemId: item.order_item_id });
  }

  /** The SKU line shown under the product name, when the snapshot carries one. */
  itemSku(item: ReturnItem): string | null {
    return item.sku ?? null;
  }

  groupFor(item: ReturnItem): FormGroup<InspectItemControls> {
    const group = this.itemGroups().get(item.id);
    if (group) {
      return group;
    }
    // Defensive only: the map is rebuilt from the same `items` the grid
    // renders, so a miss cannot happen in practice.
    const fallback = this.buildItemGroup(item);
    return fallback;
  }

  /**
   * An accessible name for a per-line control. Each of these `mat-select`s
   * and the notes input sits in a grid cell with only a column header for
   * context — a header is not an accessible name, so without this the control
   * announced nothing at all.
   */
  itemFieldLabel(item: ReturnItem, fieldKey: string): string {
    return this.i18n.instant('returns.inspect.fields.lineFieldLabel', {
      field: this.i18n.instant(fieldKey),
      line: this.itemLabel(item),
    });
  }

  itemFieldError(item: ReturnItem, field: InspectionField): string | null {
    return fieldError(this.groupFor(item).controls[field]);
  }

  itemFieldErrorId(item: ReturnItem, field: InspectionField): string {
    return 'return-item-' + item.id + '-' + field + '-error';
  }

  /** Opens a confirmation making clear this is advisory only, then submits. */
  submitInspection(): void {
    const scope = this.activeScope();
    if (!scope || !this.orderReturn() || !this.canInspect()) {
      return;
    }
    // One POST at a time: the confirm dialog of a previous submit may still
    // have its request in flight.
    if (this.submitting()) {
      return;
    }

    this.inspectForm.markAllAsTouched();
    this.itemForms.controls.forEach(clearApiErrors);
    this.itemForms.updateValueAndValidity({ emitEvent: false });
    this.inspectError.set(null);
    if (this.inspectForm.invalid) {
      this.inspectError.set('validation.summary');
      return;
    }

    const initialById = new Map(this.items().map((item) => [item.id, item]));
    const changed = this.itemForms.controls
      .map((group) => ({
        value: group.getRawValue(),
        initial: initialById.get(group.getRawValue().return_item_id),
      }))
      .filter(
        (
          entry,
        ): entry is {
          value: ReturnType<FormGroup<InspectItemControls>['getRawValue']>;
          initial: ReturnItem;
        } => entry.initial !== undefined && this.isLineChanged(entry.value, entry.initial),
      )
      .map(({ value }): InspectReturnItemPayload => this.buildLinePayload(value));

    if (changed.length === 0) {
      // Nothing actually inspected or amended — sending an empty `items`
      // array would only stamp `inspected_at` for no reason.
      this.inspectError.set('returns.inspect.noChanges');
      return;
    }

    this.confirm.run(
      {
        title: 'returns.inspect.confirmTitle',
        body: 'returns.inspect.confirmBody',
        confirmLabel: 'returns.inspect.confirm',
        destructive: false,
      },
      () => {
        if (scope !== this.activeScope()) {
          return EMPTY;
        }
        this.submitting.set(true);
        return this.api
          .inspect(scope.returnId, { items: changed }, formWriteOptions())
          .pipe(finalize(() => this.submitting.set(false)));
      },
      {
        success: 'returns.inspect.success',
        onSuccess: () => {
          if (scope === this.activeScope()) this.reload();
        },
        onError: (error) => scope !== this.activeScope() || this.handleInspectError(error, changed),
      },
    );
  }

  /**
   * A line is submitted only when the vendor actually inspected or changed
   * it — untouched lines are never sent, so the backend cannot stamp
   * `inspected_at` (or persist a coerced `restock=false`) for a line nobody
   * looked at.
   */
  private isLineChanged(
    value: ReturnType<FormGroup<InspectItemControls>['getRawValue']>,
    initial: ReturnItem,
  ): boolean {
    return (
      (value.condition ?? '') !== (initial.condition ?? '') ||
      (value.restock ?? '') !== this.toTriState(initial.restock) ||
      (value.vendor_recommendation ?? '') !== (initial.vendor_recommendation ?? '') ||
      value.inspection_notes.trim() !== (initial.inspection_notes ?? '')
    );
  }

  /**
   * One changed line's payload. Fields the vendor left at "Not set" are
   * OMITTED — never sent as `null` — because the backend treats a present
   * `restock` key as authoritative and would coerce `null` to `false`.
   */
  private buildLinePayload(
    value: ReturnType<FormGroup<InspectItemControls>['getRawValue']>,
  ): InspectReturnItemPayload {
    const line: InspectReturnItemPayload = { return_item_id: value.return_item_id };
    if (value.condition !== '') {
      line.condition = value.condition;
    }
    if (value.restock !== '') {
      line.restock = value.restock === 'true';
    }
    if (value.vendor_recommendation !== '') {
      line.vendor_recommendation = value.vendor_recommendation;
    }
    const notes = value.inspection_notes.trim();
    if (notes) {
      line.inspection_notes = notes;
    }
    return line;
  }

  /**
   * A rejected inspection is a 422 keyed `items.<index>.<field>` — exactly the
   * dotted path the form already uses, so `mapLaravelErrorsToForm` lands each
   * message on its own control. Anything that maps nowhere becomes the
   * banner's text, and the toast is suppressed (returning `true`) because the
   * message is now on screen and stays there.
   */
  private handleInspectError(error: ApiError, submitted: readonly InspectReturnItemPayload[]): boolean {
    if (error.statusCode !== 422 || !error.errors) {
      this.inspectError.set(apiErrorMessage(error));
      return true;
    }

    // The API indexes the submitted subset, while the form includes every item.
    const formIndexById = new Map(
      this.itemForms.controls.map((group, index) => [group.controls.return_item_id.value, index]),
    );
    const errors = error.errors as LaravelValidationErrors;
    const aliases: Record<string, string> = {};
    for (const path of Object.keys(errors)) {
      const match = /^items\.(\d+)\.(.+)$/.exec(path);
      if (!match) {
        continue;
      }
      const line = submitted[Number(match[1])];
      const formIndex = line ? formIndexById.get(line.return_item_id) : undefined;
      if (formIndex !== undefined) {
        aliases[path] = 'items.' + formIndex + '.' + match[2];
      }
    }
    const mapped = mapLaravelErrorsToForm(this.inspectForm, errors, { aliases });
    this.inspectError.set(mapped.unmapped[0] ?? 'validation.summary');
    return true;
  }

  private buildForm(items: readonly ReturnItem[]): void {
    this.itemForms.clear();
    const groups = new Map<number, FormGroup<InspectItemControls>>();
    items.forEach((item) => {
      const group = this.buildItemGroup(item);
      groups.set(item.id, group);
      this.itemForms.push(group);
    });
    this.itemGroups.set(groups);
  }

  private buildItemGroup(item: ReturnItem): FormGroup<InspectItemControls> {
    return this.fb.group<InspectItemControls>({
      return_item_id: this.fb.control(item.id),
      condition: this.fb.control(item.condition ?? ''),
      restock: this.fb.control(this.toTriState(item.restock)),
      vendor_recommendation: this.fb.control(item.vendor_recommendation ?? ''),
      inspection_notes: this.fb.control(item.inspection_notes ?? '', Validators.maxLength(2000)),
    });
  }

  private toTriState(value: boolean | null): TriState {
    if (value === null || value === undefined) {
      return '';
    }
    return value ? 'true' : 'false';
  }
}

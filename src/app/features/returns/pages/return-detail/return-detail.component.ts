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
import { catchError, of, tap } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { EntityReference } from '@shared/utils/entity-destinations';
import { ReturnItemCondition } from '@domain/enums/return-item-condition';
import { VendorReturnRecommendation } from '@domain/enums/vendor-return-recommendation';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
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
  returnRecommendationOptions,
  returnStatusLabels,
  returnStatusVariant,
} from '../return-views';

/** `''` stands for "not set" — the field is nullable, mat-select needs a scalar. */
type TriState = '' | 'true' | 'false';

interface InspectItemControls {
  return_item_id: FormControl<number>;
  condition: FormControl<ReturnItemCondition | ''>;
  restock: FormControl<TriState>;
  vendor_recommendation: FormControl<VendorReturnRecommendation | ''>;
  inspection_notes: FormControl<string>;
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = RETURN_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly orderReturn = signal<OrderReturn | null>(null);
  readonly returnId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly conditionLabels = translatedComputed(() => returnConditionLabels(this.i18n));
  readonly conditionOptions = translatedComputed(() => returnConditionOptions(this.i18n));
  readonly recommendationOptions = translatedComputed(() => returnRecommendationOptions(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('returns.emptyValue'));

  readonly statusVariant = returnStatusVariant;

  readonly items = computed(() => this.orderReturn()?.items ?? []);

  readonly orderReference = computed<EntityReference>(() => ({
    type: 'order',
    id: this.orderReturn()?.order_id ?? null,
  }));

  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(this.orderReturn()?.created_at ?? null, this.locale, 'long', this.dash()),
  );
  readonly approvedAt = computed(() =>
    formatBackendUtcDateTime(this.orderReturn()?.approved_at ?? null, this.locale, 'medium', this.dash()),
  );
  readonly receivedAt = computed(() =>
    formatBackendUtcDateTime(this.orderReturn()?.received_at ?? null, this.locale, 'medium', this.dash()),
  );

  readonly canInspect = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, RETURN_PERMISSIONS.inspect),
  );

  readonly inspectForm = this.fb.group({
    items: this.fb.array<FormGroup<InspectItemControls>>([]),
  });

  get itemForms(): FormArray<FormGroup<InspectItemControls>> {
    return this.inspectForm.controls.items;
  }

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.returnId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.returnId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/returns']);
  }

  statusText(status: number): string {
    return this.statusLabels()[status] ?? String(status);
  }

  itemLabel(item: ReturnItem): string {
    return this.i18n.instant('returns.detail.itemLabel', { orderItemId: item.order_item_id });
  }

  /** Opens a confirmation making clear this is advisory only, then submits. */
  submitInspection(): void {
    const id = this.returnId();
    if (id === null) {
      return;
    }

    this.inspectForm.markAllAsTouched();
    if (this.inspectForm.invalid) {
      return;
    }

    const payload = {
      items: this.itemForms.controls.map((group): InspectReturnItemPayload => {
        const value = group.getRawValue();
        return {
          return_item_id: value.return_item_id,
          condition: value.condition === '' ? null : value.condition,
          restock: value.restock === '' ? null : value.restock === 'true',
          vendor_recommendation:
            value.vendor_recommendation === '' ? null : value.vendor_recommendation,
          inspection_notes: value.inspection_notes.trim() || null,
        };
      }),
    };

    this.confirm.run(
      {
        title: 'returns.inspect.confirmTitle',
        body: 'returns.inspect.confirmBody',
        confirmLabel: 'returns.inspect.confirm',
        destructive: false,
      },
      () => this.api.inspect(id, payload, formWriteOptions()),
      {
        success: 'returns.inspect.success',
        onSuccess: () => this.load(id),
        onError: () => false,
      },
    );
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
          this.orderReturn.set(found);
          this.buildForm(found.items ?? []);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private buildForm(items: readonly ReturnItem[]): void {
    this.itemForms.clear();
    items.forEach((item) => {
      this.itemForms.push(
        this.fb.group<InspectItemControls>({
          return_item_id: this.fb.control(item.id),
          condition: this.fb.control(item.condition ?? ''),
          restock: this.fb.control(this.toTriState(item.restock)),
          vendor_recommendation: this.fb.control(item.vendor_recommendation ?? ''),
          inspection_notes: this.fb.control(item.inspection_notes ?? '', Validators.maxLength(2000)),
        }),
      );
    });
  }

  private toTriState(value: boolean | null): TriState {
    if (value === null || value === undefined) {
      return '';
    }
    return value ? 'true' : 'false';
  }
}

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
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ShipmentStatus, ShipmentStatusValues } from '@domain/enums/shipment-status';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ShipmentLabelListComponent } from '../../../shipping-labels/pages/shipment-label-list/shipment-label-list.component';
import { SHIPPING_LABEL_PERMISSIONS } from '../../../shipping-labels/shipping-labels.permissions';
import { Shipment } from '../../models/shipment.model';
import { SHIPPING_PERMISSIONS } from '../../shipping.permissions';
import { ShippingApiService } from '../../services/shipping-api.service';
import { shipmentStatusLabels, shipmentStatusVariant } from '../shipping-views';

/**
 * One shipment, with its full timeline.
 *
 * **Two distinct write actions, never merged**, matching the two backend
 * routes exactly:
 * - "Update tracking" (`vendor.shipments.tracking`) is a plain field edit on
 *   carrier/tracking number/URL — it creates no timeline row.
 * - "Add event" (`vendor.shipments.events`) creates a new `ShipmentEvent`
 *   row and, when a status is chosen, also moves the shipment's own status —
 *   a side effect the copy calls out rather than hides.
 *
 * The shipment-labels section is embedded below (no route of its own — see
 * `features/shipping-labels`), gated on its own `vendor.shipping-labels.show`
 * permission independently of the shipment's own `tracking`/`events` keys.
 */
@Component({
  selector: 'app-shipment-detail',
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
    DateFieldComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    HasPermissionDirective,
    StatusChipComponent,
    ShipmentLabelListComponent,
  ],
  templateUrl: './shipment-detail.component.html',
  styleUrl: './shipment-detail.component.scss',
})
export class ShipmentDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly permissionsMap = SHIPPING_PERMISSIONS;
  readonly labelPermissionsMap = SHIPPING_LABEL_PERMISSIONS;
  /**
   * Every `ShipmentStatus`, deliberately.
   *
   * There is **no transition graph to constrain these to**: unlike Order,
   * `Modules/Shipping` ships no transition map at all —
   * `ShipmentService::addEvent()/addEventForVendor()` assign
   * `$shipment->status = $data['status']` unconditionally, and
   * `AddShipmentEventRequest` validates only `Rule::in(ShipmentStatus::values())`.
   * A shipment in a terminal state therefore accepts any status the backend
   * knows; narrowing the list here would invent a client-only rule and block
   * legitimate corrections (a delivered parcel later coming back as
   * `RETURNED`, a mis-scanned `DISPATCHED` being walked back).
   *
   * A signal so the list stays a stable class member for AOT.
   */
  readonly statusOptions = signal<readonly ShipmentStatus[]>(ShipmentStatusValues);

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly shipment = signal<Shipment | null>(null);
  readonly shipmentId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('shipping.emptyValue'));
  readonly statusVariant = shipmentStatusVariant;

  /** Newest first — the most recently added event is the one an operator just read. */
  readonly events = computed(() => [...(this.shipment()?.events ?? [])].reverse());

  readonly canUpdateTracking = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, SHIPPING_PERMISSIONS.tracking),
  );
  readonly canAddEvent = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, SHIPPING_PERMISSIONS.events),
  );

  /**
   * `AddTrackingRequest::rules()` — every field `['sometimes', 'nullable',
   * 'string', 'max:255']`, so nothing here is required and 255 is the only
   * bound.
   *
   * `tracking_url` deliberately gets **no** URL validator: the rule is
   * `string`, not `url` (unlike `UpdateVendorRequest::website`, which is where
   * `httpUrlValidator` belongs). Carriers hand out tracking references that
   * are not URLs at all, and rejecting a value the backend accepts would
   * invent a client-only rule. The value is rendered through `[href]`, which
   * Angular's URL sanitizer already neutralises.
   */
  readonly trackingForm = this.fb.group({
    carrier: ['', Validators.maxLength(255)],
    tracking_number: ['', Validators.maxLength(255)],
    tracking_url: ['', Validators.maxLength(255)],
  });
  private readonly trackingSubmit = createAsyncFormSubmit();
  readonly trackingBusy = this.trackingSubmit.busy;
  readonly trackingError = this.trackingSubmit.formError;

  /**
   * `status` is REQUIRED, not optional.
   *
   * `AddShipmentEventRequest::rules()` marks it `['required', 'integer',
   * Rule::in(...)]`, so the form's old "leave status unchanged" option —
   * which submitted no `status` at all — was a guaranteed 422 every single
   * time it was chosen. The option is gone and the field validates here, so
   * the rejection is prevented rather than round-tripped.
   *
   * The rest of `AddShipmentEventRequest::rules()`, matched exactly:
   * `description` is `['sometimes', 'nullable', 'string']` with **no** `max`
   * against a `text` column — the old `maxLength(1000)` (and the matching
   * `maxlength` attribute) was a client-only cap that silently stopped an
   * operator mid-sentence on a long handover note. `location` keeps its
   * `max:255`, and `occurred_at` is `nullable|date`, which `app-date-field`
   * cannot produce an invalid value for.
   */
  readonly eventForm = this.fb.group({
    status: this.fb.control<ShipmentStatus | ''>('', Validators.required),
    description: [''],
    location: ['', Validators.maxLength(255)],
    occurred_at: this.fb.control<string | null>(null),
  });
  private readonly eventSubmit = createAsyncFormSubmit();
  readonly eventBusy = this.eventSubmit.busy;
  readonly eventError = this.eventSubmit.formError;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.shipmentId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.shipmentId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/shipping']);
  }

  statusText(value: ShipmentStatus): string {
    return this.statusLabels()[value] ?? String(value);
  }

  fieldError(control: 'carrier' | 'tracking_number' | 'tracking_url'): string | null {
    return fieldError(this.trackingForm.controls[control]);
  }

  /**
   * The event form's own field errors.
   *
   * This page has two independent forms; `fieldError()` above is typed to the
   * tracking form's controls, so the event form had no way to surface a
   * field-level message at all — a 422 on `status`/`description`/`location`
   * had nowhere to land.
   */
  eventFieldError(control: 'status' | 'description' | 'location' | 'occurred_at'): string | null {
    return fieldError(this.eventForm.controls[control]);
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  /** Pure field update — no new timeline row. */
  submitTracking(): void {
    const id = this.shipmentId();
    if (id === null || !this.trackingSubmit.begin(this.trackingForm)) {
      return;
    }

    const raw = this.trackingForm.getRawValue();
    this.api
      .addTracking(
        id,
        {
          carrier: raw.carrier.trim() || null,
          tracking_number: raw.tracking_number.trim() || null,
          tracking_url: raw.tracking_url.trim() || null,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.trackingSubmit.finish();
          this.toast.success('shipping.detail.tracking.success');
          this.load(id);
        },
        // `fail()` lands a 422's `carrier`/`tracking_number`/`tracking_url`
        // messages on those controls — the old `apiErrorMessage` put the whole
        // rejection in the banner and left every field looking accepted.
        error: (error: ApiError) => {
          this.trackingSubmit.fail(error, { form: this.trackingForm });
        },
      });
  }

  /** Creates a new timeline row; a chosen status also moves the shipment's own status. */
  submitEvent(): void {
    const id = this.shipmentId();
    if (id === null || !this.eventSubmit.begin(this.eventForm)) {
      return;
    }

    const raw = this.eventForm.getRawValue();
    this.api
      .addEvent(
        id,
        {
          // Guaranteed non-empty by the control's `required` validator above.
          status: raw.status || undefined,
          description: raw.description.trim() || null,
          location: raw.location.trim() || null,
          occurred_at: raw.occurred_at || null,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.eventSubmit.finish();
          this.toast.success('shipping.detail.events.success');
          this.eventForm.reset({ status: '', description: '', location: '', occurred_at: null });
          this.load(id);
        },
        // Same taxonomy as every other write form: `fail()` maps a 422 onto
        // `status`/`description`/`location`/`occurred_at` and keeps only what
        // mapped nowhere for the banner.
        error: (error: ApiError) => {
          this.eventSubmit.fail(error, { form: this.eventForm });
        },
      });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .show(id)
      .pipe(
        tap((shipment) => {
          if (!shipment) {
            this.status.set('not-found');
            return;
          }
          this.shipment.set(shipment);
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

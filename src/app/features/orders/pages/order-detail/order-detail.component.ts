import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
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
import { OrderStatus } from '@domain/enums/order-status';
import { Order, canTransitionOrder, isTerminalOrderStatus } from '@domain/models/order.model';
import { SHIPPING_PERMISSIONS } from '@features/shipping/shipping.permissions';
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
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { OrdersApiService } from '../../services/orders-api.service';
import {
  CreateShipmentDialogComponent,
  CreateShipmentDialogData,
} from './create-shipment-dialog.component';
import {
  orderItemColumns,
  orderStatusLabels,
  orderStatusVariant,
  orderTotalRows,
  vendorTotalRows,
  paymentStatusLabels,
  paymentStatusVariant,
  shippingStatusLabels,
  shippingStatusVariant,
} from '../order-views';

/**
 * One order, from this vendor's point of view: what this vendor sold on it,
 * what it cost, where it ships, and what the vendor can do about it.
 *
 * **PII-redacted.** `buyer_name` and `shipping_address` (phone stripped) are
 * the only buyer-identifying fields the backend sends — no email, no phone,
 * anywhere on this page. There is nothing to fall back to, so none is
 * rendered, not even as a dash placeholder.
 *
 * **Only legal, vendor-permitted status moves are offered**, mirroring
 * `OrderService::TRANSITION_MAP` intersected with the vendor-specific
 * cancellation restriction (`ORDER_TRANSITIONS` in the domain model). An
 * illegal move throws server-side (422) regardless, and the global error
 * interceptor toasts it; the order is reloaded afterwards so the page reflects
 * whatever the order's real current status turned out to be.
 */
@Component({
  selector: 'app-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatCardModule,
    MatFormFieldModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './order-detail.component.html',
  styleUrl: './order-detail.component.scss',
})
export class OrderDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(OrdersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = ORDER_PERMISSIONS;
  readonly shippingPermissions = SHIPPING_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly order = signal<Order | null>(null);
  readonly orderId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly paymentLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly shippingLabels = translatedComputed(() => shippingStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('orders.emptyValue'));

  readonly statusVariant = orderStatusVariant;
  readonly paymentVariant = paymentStatusVariant;
  readonly shippingVariant = shippingStatusVariant;

  readonly items = computed(() => this.order()?.items ?? []);
  readonly itemColumns = translatedComputed(() => orderItemColumns(this.i18n));
  readonly shippingAddress = computed(() => this.order()?.shipping_address ?? null);

  /** Newest first: the most recent change is the one being acted on. */
  readonly history = computed(() => [...(this.order()?.status_history ?? [])].reverse());

  /**
   * This vendor's own share. Empty when the backend did not load `items`, in
   * which case only the whole-order block renders — see `vendorTotalRows`.
   */
  readonly vendorTotals = computed(() => {
    const current = this.order();
    return current ? vendorTotalRows(current) : [];
  });

  /**
   * The order's currency code for display, or `null` when the relation was
   * not eager-loaded — `money` then formats the figure without a code rather
   * than guessing one.
   */
  readonly currencyCode = computed(() => this.order()?.currency?.code ?? null);

  readonly totals = computed(() => {
    const current = this.order();
    return current ? orderTotalRows(current) : [];
  });

  readonly placedAt = computed(() =>
    formatBackendUtcDateTime(
      this.order()?.placed_at ?? this.order()?.created_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );

  readonly isTerminal = computed(() => {
    const current = this.order();
    return current ? isTerminalOrderStatus(current.status) : false;
  });

  readonly canUpdateStatus = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, ORDER_PERMISSIONS.updateStatus),
  );

  /** The forward moves this vendor admin is both technically and permission-wise allowed to make. */
  readonly availableTransitions = computed<readonly OrderStatus[]>(() => {
    const current = this.order();
    if (!current || !this.canUpdateStatus()) {
      return [];
    }
    return (Object.keys(this.statusLabels()) as OrderStatus[]).filter((target) =>
      canTransitionOrder(current.status, target),
    );
  });

  readonly statusForm = this.fb.group({
    target: this.fb.control<OrderStatus | ''>('', Validators.required),
    comment: ['', Validators.maxLength(500)],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.orderId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.orderId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/orders']);
  }

  /**
   * The only entry point for creating a shipment — `features/shipping` has
   * no create route of its own, since a shipment always needs the `order_id`
   * this page already has in hand.
   */
  createShipment(): void {
    const id = this.orderId();
    if (id === null) {
      return;
    }

    this.dialog
      .open<CreateShipmentDialogComponent, CreateShipmentDialogData, boolean>(
        CreateShipmentDialogComponent,
        { data: { orderId: id } },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((created) => {
        if (created) {
          this.toast.success('orders.detail.createShipment.success');
        }
      });
  }

  statusText(status: OrderStatus): string {
    return this.statusLabels()[status] ?? status;
  }

  /**
   * Spans the whole confirm → `PUT /orders/{id}/status` → reload round trip.
   * `createConfirmAction` owns it, so the submit button reports the request
   * rather than only the form's own validity — and `run()` refuses to start a
   * second transition while one is in flight.
   */
  readonly statusBusy = this.confirm.busy;

  /**
   * `status` is `['required', 'string', 'in:…']` on `UpdateOrderStatusRequest`.
   * The target select had no error surface at all: an empty one only ever
   * greyed the submit button out, which said something was wrong without
   * saying what.
   */
  targetError(): string | null {
    return fieldError(this.statusForm.controls.target);
  }

  /** `comment` is `['nullable', 'string', 'max:500']`. */
  commentError(): string | null {
    return fieldError(this.statusForm.controls.comment, {
      maxlength: 'orders.transitions.commentTooLong',
    });
  }

  /** Opens a confirmation, then moves the order to the form's chosen target status. */
  submitStatusChange(): void {
    const id = this.orderId();
    if (id === null) {
      return;
    }

    this.statusForm.markAllAsTouched();
    if (this.statusForm.invalid) {
      return;
    }

    const { target, comment } = this.statusForm.getRawValue();
    if (!target) {
      return;
    }

    this.confirm.run(
      {
        title: 'orders.transitions.title',
        body: 'orders.transitions.prompt',
        bodyParams: { status: this.statusText(target), number: this.order()?.order_number ?? '' },
        confirmLabel: 'orders.transitions.confirm',
        destructive: false,
      },
      () =>
        this.api.updateStatus(
          id,
          { status: target, comment: comment.trim() || null },
          formWriteOptions(),
        ),
      {
        success: 'orders.transitions.success',
        onSuccess: () => {
          this.statusForm.reset({ target: '', comment: '' });
          this.load(id);
        },
        onError: (error) => this.handleTransitionError(error, id),
      },
    );
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  /**
   * A rejected transition is a 422, and it means the order moved underneath
   * the page — another vendor staffer, or an event from the payment provider.
   * Surfacing the server's reason and reloading shows what the state actually
   * is now.
   */
  private handleTransitionError(
    error: { statusCode: number; message?: string },
    id: number,
  ): boolean {
    if (error.statusCode === 422) {
      this.toast.error(apiErrorMessage(error, 'orders.transitions.illegal'));
      this.load(id);
      return true;
    }
    return false;
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .show(id)
      .pipe(
        tap((order) => {
          if (!order) {
            this.status.set('not-found');
            return;
          }
          this.order.set(order);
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

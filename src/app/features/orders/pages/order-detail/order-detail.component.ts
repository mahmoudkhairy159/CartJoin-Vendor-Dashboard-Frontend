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
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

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
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { OrdersApiService } from '../../services/orders-api.service';
import {
  CreateShipmentDialogComponent,
  CreateShipmentDialogData,
} from './create-shipment-dialog.component';
import {
  UpdateOrderStatusDialogComponent,
  UpdateOrderStatusDialogData,
  UpdateOrderStatusDialogResult,
} from './update-status-dialog.component';
import {
  orderItemColumns,
  orderStatusLabels,
  orderStatusVariant,
  orderTotalRows,
  orderUnitCount,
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
 * **Header + horizontal tabs**, like every other detail screen here. The tab
 * set is derived strictly from what the vendor `GET orders/{id}` response
 * actually carries — summary/totals, the vendor-scoped `items[]`, the single
 * `shipping_address`, and `status_history[]`. There is deliberately no
 * Shipments, Returns, Refunds or Invoices tab: none of those vendor list
 * endpoints exposes an `order_id` filter (see `SHIPMENT_FILTER_SPEC`,
 * `RETURN_FILTER_SPEC`, `REFUND_FILTER_SPEC`, `INVOICE_FILTER_SPEC`), and the
 * order payload embeds none of them, so such a tab could only show an
 * unscoped list pretending to belong to this order.
 *
 * Tabs are lazily stamped by `matTabContent`, so each body reads only from the
 * one `show()` response this page already holds — no tab fetches anything.
 *
 * **PII-redacted.** `buyer_name` and `shipping_address` (phone stripped) are
 * the only buyer-identifying fields the backend sends — no email, no phone,
 * anywhere on this page. There is nothing to fall back to, so none is
 * rendered, not even as a dash placeholder.
 *
 * **Only legal, vendor-permitted status moves are offered**, mirroring
 * `OrderService::TRANSITION_MAP` intersected with the vendor-specific
 * cancellation restriction (`ORDER_TRANSITIONS` in the domain model). An
 * illegal move throws server-side (422) regardless; the message is surfaced
 * and the order is reloaded afterwards so the page reflects whatever the
 * order's real current status turned out to be.
 */
@Component({
  selector: 'app-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './order-detail.component.html',
  styleUrl: './order-detail.component.scss',
})
export class OrderDetailComponent {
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

  /** Σ(quantity) over this vendor's lines; `null` when `items` was not loaded. */
  readonly unitCount = computed(() => {
    const current = this.order();
    return current ? orderUnitCount(current) : null;
  });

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

  /**
   * Counts come from the already-loaded payload, so no tab costs a request to
   * label itself. `shipping` counts the single embedded address (0 or 1), not
   * shipments — the vendor order payload carries no shipments.
   */
  /**
   * Order-scoped related lists (refunds/returns/shipments/commissions), each
   * enforced server-side inside this vendor's own scope — see
   * `relatedDetailTabs` for the per-filter verification notes.
   */
  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.order()?.id));

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'orders.detail.tabs.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'orders.detail.tabs.items',
      icon: 'ri-shopping-bag-line',
      count: this.items().length,
    },
    {
      id: 'shipping',
      labelKey: 'orders.detail.tabs.shipping',
      icon: 'ri-map-pin-line',
      count: this.shippingAddress() ? 1 : 0,
    },
    {
      id: 'timeline',
      labelKey: 'orders.detail.tabs.timeline',
      icon: 'ri-time-line',
      count: this.history().length,
    },
  ]);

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
   * Opens the status-change dialog; the dialog is the confirmation step, so a
   * non-null result is a decision already taken and is applied straight away.
   */
  openStatusDialog(): void {
    const record = this.order();
    if (!record || this.availableTransitions().length === 0) {
      return;
    }

    this.dialog
      .open<
        UpdateOrderStatusDialogComponent,
        UpdateOrderStatusDialogData,
        UpdateOrderStatusDialogResult | null
      >(UpdateOrderStatusDialogComponent, {
        data: {
          orderNumber: record.order_number,
          transitions: this.availableTransitions(),
          labels: this.statusLabels(),
        },
        panelClass: 'app-dialog-panel',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result) {
          this.applyStatusChange(result);
        }
      });
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  /** Moves the order to the chosen target status and re-reads it afterwards. */
  private applyStatusChange(result: UpdateOrderStatusDialogResult): void {
    const id = this.orderId();
    if (id === null) {
      return;
    }

    this.api
      .updateStatus(id, { status: result.status, comment: result.comment }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          // Status endpoints answer message-only envelopes, so "changed" and
          // "already in that state" are indistinguishable here — both succeed.
          this.toast.success('orders.transitions.success');
          this.load(id);
        },
        error: (error: ApiError) => {
          if (!this.handleTransitionError(error, id)) {
            this.toast.error(error.message || 'errors.generic');
          }
        },
      });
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
      this.toast.error(error.message || 'orders.transitions.illegal');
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
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

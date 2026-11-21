import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { ToastService } from '@core/notifications/toast.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { OrderStatus } from '@domain/enums/order-status';
import { PaymentPaymentStatus } from '@domain/enums/payment-payment-status';
import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';
import {
  Order,
  OrderItem,
  OrderShippingAddress,
  canTransitionOrder,
  isTerminalOrderStatus,
} from '@domain/models/order.model';
import { VendorPayment } from '@domain/models/payment.model';
import { SHIPPING_PERMISSIONS } from '@features/shipping/shipping.permissions';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ImageThumbnailComponent } from '@shared/components/image-thumbnail/image-thumbnail.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  StatusTimelineComponent,
  StatusTimelineEntry,
} from '@shared/components/status-timeline/status-timeline.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { createDetailPage } from '@shared/utils/detail-page';
import { currencyCodeForRecord } from '@shared/utils/currency-code';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { OrdersApiService } from '../../services/orders-api.service';
import {
  orderStatusLabels,
  orderUnitCount,
  paymentStatusLabels,
  shippingStatusLabels,
} from '../order-views';
import {
  orderPaymentStatusVariant,
  orderShippingStatusVariant,
  orderStatusVariant,
  paymentRowStatusVariant,
} from '../../order-display.util';
import { orderActorLabelKey } from '../../order-actors';
import { OrderDetailSummaryComponent } from './order-detail-summary.component';
import { OrderMoneyDetailsComponent } from './order-money-details.component';
import {
  CreateShipmentDialogComponent,
  CreateShipmentDialogData,
} from './create-shipment-dialog.component';
import {
  UpdateOrderStatusDialogComponent,
  UpdateOrderStatusDialogData,
  UpdateOrderStatusDialogResult,
} from './update-status-dialog.component';

/**
 * One order, from this vendor's point of view — laid out like the admin
 * dashboard's order detail: hero header with the three status chips, a summary
 * strip, then a tabbed card whose overview splits into a main column (facts,
 * items/addresses accordion, totals + tender) and an aside (timing + status
 * timeline).
 *
 * Every tab renders from the **one** `show()` response this page already
 * holds — the embedded `items` / `shipping_address` / `status_history` /
 * `payments` collections are complete, not partial API pages, so they render
 * whole rather than fake-paginated. Related tabs (refunds, returns,
 * shipments, commissions) stay server-filtered lists via `relatedDetailTabs`.
 *
 * **PII-redacted.** `buyer_name` and `shipping_address` (phone stripped) are
 * the only buyer-identifying fields the backend sends — no email, no phone,
 * anywhere on this page. There is nothing to fall back to, so none is
 * rendered, not even as a dash placeholder.
 *
 * **Vendor write path preserved.** Unlike the admin (read-only), this page
 * keeps the two vendor verbs in the header: the status transition (only legal,
 * vendor-permitted moves — an illegal one 422s and the page re-reads the
 * order) and shipment creation, both above the tabs because they act on the
 * whole order.
 */
@Component({
  selector: 'app-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    NgTemplateOutlet,
    MoneyPipe,
    TranslatePipe,
    MatExpansionModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailSectionComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    RelativeDateComponent,
    EntityLinkComponent,
    ImageThumbnailComponent,
    InfoCardComponent,
    HasPermissionDirective,
    StatusChipComponent,
    StatusTimelineComponent,
    OrderDetailSummaryComponent,
    OrderMoneyDetailsComponent,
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
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);

  readonly permissionsMap = ORDER_PERMISSIONS;
  readonly packingPermissions = SHIPPING_PERMISSIONS;
  readonly shippingPermissions = SHIPPING_PERMISSIONS;

  private readonly detail = createDetailPage<Order>({
    route: this.route,
    fetch: (id) => this.api.show(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly statusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly paymentLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly shippingLabels = translatedComputed(() => shippingStatusLabels(this.i18n));
  /** Labels for a payment row's own status (`payments.status.*`). */
  readonly paymentRowLabels = translatedComputed<Record<string, string>>(() => ({
    [PaymentPaymentStatus.PENDING]: this.i18n.instant('payments.status.pending'),
    [PaymentPaymentStatus.AWAITING_CONFIRMATION]: this.i18n.instant(
      'payments.status.awaitingConfirmation',
    ),
    [PaymentPaymentStatus.PENDING_APPROVAL]: this.i18n.instant('payments.status.pendingApproval'),
    [PaymentPaymentStatus.PAID]: this.i18n.instant('payments.status.paid'),
    [PaymentPaymentStatus.FAILED]: this.i18n.instant('payments.status.failed'),
    [PaymentPaymentStatus.REFUNDED]: this.i18n.instant('payments.status.refunded'),
    [PaymentPaymentStatus.PARTIAL_REFUND]: this.i18n.instant('payments.status.partialRefund'),
    [PaymentPaymentStatus.EXPIRED]: this.i18n.instant('payments.status.expired'),
  }));
  /** Gateway provider display names (`payments.provider.*`). */
  readonly providerLabels = translatedComputed<Record<string, string>>(() => ({
    [PaymentGatewayProvider.COD]: this.i18n.instant('payments.provider.cod'),
    [PaymentGatewayProvider.BANK_TRANSFER]: this.i18n.instant('payments.provider.bankTransfer'),
    [PaymentGatewayProvider.PAYMOB]: this.i18n.instant('payments.provider.paymob'),
    [PaymentGatewayProvider.SYSTEM_CREDIT]: this.i18n.instant('payments.provider.systemCredit'),
  }));

  readonly statusVariant = orderStatusVariant;
  readonly paymentVariant = orderPaymentStatusVariant;
  readonly shippingVariant = orderShippingStatusVariant;
  readonly paymentRowVariant = paymentRowStatusVariant;

  readonly items = computed<readonly OrderItem[]>(() => this.record()?.items ?? []);
  readonly shippingAddress = computed(() => this.record()?.shipping_address ?? null);
  /**
   * The show endpoint eager-loads `payments` (embedded through the Payment
   * module's vendor resource) — a complete embedded collection, not a partial
   * API page.
   */
  readonly payments = computed<readonly VendorPayment[]>(() => this.record()?.payments ?? []);

  /**
   * Newest first. `OrderStatusHistory` applies no ordering to the eager-load,
   * so the order is imposed here (mirrors the admin page).
   */
  readonly history = computed(() =>
    [...(this.record()?.status_history ?? [])].sort(
      (a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id,
    ),
  );

  /**
   * The shared timeline's entries, mapped from the newest-first history: the
   * chip reads the from → to transition (a null from-status is the origin),
   * the timestamp and the reduced actor ride the timeline's own slots, and the
   * operator's comment becomes the note.
   */
  readonly timelineEntries = computed<readonly StatusTimelineEntry[]>(() =>
    this.history().map((entry) => ({
      label: this.timelineLabel(entry),
      value: entry.to_status ?? '',
      enumName: 'OrderStatus',
      at: entry.created_at,
      actor: this.timelineActor(entry),
      variant: this.statusVariant((entry.to_status ?? null) as never),
      note: entry.comment ?? null,
    })),
  );

  /** "From → To" like the admin timeline; a null from-status is the origin. */
  timelineLabel(entry: OrderStatusHistoryLike): string {
    const to = this.historyStatusLabel(entry.to_status);
    return entry.from_status ? `${this.historyStatusLabel(entry.from_status)} → ${to}` : to;
  }

  /**
   * The reduced actor kind ("Vendor admin") rides the name slot so the shared
   * label keeps the kind + muted `#id` treatment — the raw FQCN never
   * renders. A row with no actor id at all contributes no actor line.
   */
  private timelineActor(entry: OrderStatusHistoryLike): StatusTimelineEntry['actor'] {
    if (!entry.changed_by_id) {
      return null;
    }
    const labelKey = orderActorLabelKey(entry.changed_by_type);
    return {
      id: entry.changed_by_id,
      name:
        (labelKey ? this.i18n.instant(labelKey) : this.i18n.instant('orders.actors.unknown')) ||
        null,
      type: entry.changed_by_type ?? null,
    };
  }

  readonly title = computed(() => this.record()?.order_number ?? '');
  /** Σ(quantity) over this vendor's lines; `null` when `items` was not loaded. */
  readonly unitCount = computed(() => {
    const current = this.record();
    return current ? orderUnitCount(current) : null;
  });

  readonly currencyCode = currencyCodeForRecord(this.record);

  readonly isTerminal = computed(() => {
    const current = this.record();
    return current ? isTerminalOrderStatus(current.status) : false;
  });

  readonly statusBusy = signal(false);

  readonly canUpdateStatus = computed(() =>
    this.permissions.has(this.session.vendorAdmin()?.role, ORDER_PERMISSIONS.updateStatus),
  );

  /** The forward moves this vendor admin is both technically and permission-wise allowed to make. */
  readonly availableTransitions = computed<readonly OrderStatus[]>(() => {
    const current = this.record();
    if (!current || current.settlement_review_at || !this.canUpdateStatus()) {
      return [];
    }
    return (Object.keys(this.statusLabels()) as OrderStatus[]).filter(
      (target) =>
        (target !== OrderStatus.CANCELLED || current.can_cancel !== false) &&
        canTransitionOrder(current.status, target),
    );
  });

  /**
   * Counts come from the already-loaded payload, so no tab costs a request to
   * label itself. `addresses` counts the single embedded shipping address
   * (0 or 1); there is deliberately no notes tab — order notes are
   * staff-internal content the vendor guard never receives.
   */
  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'orders.detail.tabs.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'orders.detail.tabs.items',
      icon: 'ri-shopping-bag-line',
      count: this.items().length,
    },
    {
      id: 'addresses',
      labelKey: 'orders.detail.tabs.addresses',
      icon: 'ri-map-pin-line',
      count: this.shippingAddress() ? 1 : 0,
    },
    {
      id: 'timeline',
      labelKey: 'orders.detail.tabs.timeline',
      icon: 'ri-time-line',
      count: this.history().length,
    },
    {
      id: 'payments',
      labelKey: 'payments.title',
      icon: 'ri-bank-card-line',
      count: this.payments().length,
    },
  ]);

  /**
   * Order-scoped related lists (refunds/returns/shipments/commissions), each
   * enforced server-side inside this vendor's own scope — see
   * `relatedDetailTabs` for the per-filter verification notes.
   */
  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.record()?.id));

  /** Line-item columns mirror the admin table's set, now that the payload carries the per-unit figures. */
  readonly itemColumns = translatedComputed<readonly DataTableColumn<OrderItem>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: this.i18n.instant('imagePreview.column') },
    { key: 'product', header: this.i18n.instant('orders.items.product') },
    { key: 'sku', header: this.i18n.instant('orders.items.sku') },
    { key: 'unit_price', header: this.i18n.instant('orders.items.unitPrice'), align: 'end' },
    { key: 'unit_discount', header: this.i18n.instant('orders.items.unitDiscount'), align: 'end' },
    { key: 'tax_amount', header: this.i18n.instant('orders.items.tax'), align: 'end' },
    { key: 'quantity', header: this.i18n.instant('orders.items.quantity'), align: 'end' },
    { key: 'line_total', header: this.i18n.instant('orders.items.lineTotal'), align: 'end' },
  ]);

  /** Embedded payments table — gateway transaction identifiers stay redacted server-side. */
  readonly paymentColumns = translatedComputed<readonly DataTableColumn<VendorPayment>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'provider',
      header: this.i18n.instant('payments.columns.provider'),
      cell: (payment) => this.providerLabel(payment.provider),
    },
    { key: 'amount', header: this.i18n.instant('payments.columns.amount'), align: 'end' },
    { key: 'status', header: this.i18n.instant('payments.columns.status') },
    {
      key: 'refunded_amount',
      header: this.i18n.instant('payments.columns.refundedAmount'),
      align: 'end',
    },
    { key: 'paid_at', header: this.i18n.instant('payments.columns.paidAt'), align: 'end' },
  ]);

  backToList(): void {
    void this.router.navigate(['/orders']);
  }

  /**
   * The only entry point for creating a shipment — `features/shipping` has
   * no create route of its own, since a shipment always needs the `order_id`
   * this page already has in hand.
   */
  createShipment(): void {
    const id = this.record()?.id;
    if (id === undefined) {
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

  /** Provider display name for the embedded payments tab. */
  providerLabel(provider: string | null): string {
    return provider ? (this.providerLabels()[provider] ?? provider) : this.emptyValue();
  }

  /**
   * Opens the status-change dialog; the dialog is the confirmation step, so a
   * non-null result is a decision already taken and is applied straight away.
   */
  openStatusDialog(): void {
    const current = this.record();
    if (!current || this.statusBusy() || this.availableTransitions().length === 0) {
      return;
    }

    this.dialog
      .open<
        UpdateOrderStatusDialogComponent,
        UpdateOrderStatusDialogData,
        UpdateOrderStatusDialogResult | null
      >(UpdateOrderStatusDialogComponent, {
        data: {
          orderNumber: current.order_number,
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

  /**
   * The umbrella invoice's number. `show` eager-loads `invoice`, so
   * `invoice_number` is present whenever `invoice_id` is; `#id` is the
   * defensive fallback and the dash covers a pre-invoice-module order.
   */
  invoiceLabel(current: Order): string {
    return (
      current.invoice_number?.trim() ||
      (current.invoice_id ? `#${current.invoice_id}` : this.emptyValue())
    );
  }

  addressName(address: OrderShippingAddress): string {
    return [address.first_name, address.last_name].filter(Boolean).join(' ') || this.emptyValue();
  }

  /** Street → city → state → postcode → country, skipping the blank parts. */
  addressLines(address: OrderShippingAddress): readonly string[] {
    return [
      address.address_line_1,
      address.address_line_2,
      [address.city, address.state, address.postal_code].filter(Boolean).join(', '),
      address.country,
    ].filter((line): line is string => Boolean(line && line.trim()));
  }

  historyStatusLabel(value: string | null): string {
    return value ? (this.statusLabels()[value] ?? value) : this.emptyValue();
  }

  emptyValue(): string {
    return this.i18n.instant('orders.emptyValue');
  }

  /**
   * Moves the order to the chosen target status and re-reads it afterwards. A
   * rejected transition is a 422, and it means the order moved underneath the
   * page — another vendor staffer, or an event from the payment provider.
   * Surfacing the server's reason and reloading shows what the state actually
   * is now.
   */
  private applyStatusChange(result: UpdateOrderStatusDialogResult): void {
    const id = this.record()?.id;
    if (id === undefined || this.statusBusy()) {
      return;
    }

    this.statusBusy.set(true);
    this.api
      .updateStatus(id, { status: result.status, comment: result.comment }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.statusBusy.set(false)))
      .subscribe({
        next: () => {
          // Status endpoints answer message-only envelopes, so "changed" and
          // "already in that state" are indistinguishable here — both succeed.
          this.toast.success('orders.transitions.success');
          this.reload();
        },
        error: (error: ApiError) => {
          if (error.statusCode === 422) {
            this.toast.error(apiErrorMessage(error, 'orders.transitions.illegal'));
            this.reload();
            return;
          }
          this.toast.error(apiErrorMessage(error));
        },
      });
  }
}

/** The slice of a `status_history` row the timeline mapping reads. */
interface OrderStatusHistoryLike {
  from_status: string | null;
  to_status: string | null;
  comment: string | null;
  changed_by_id: number | null;
  changed_by_type: string | null;
  created_at: string | null;
}

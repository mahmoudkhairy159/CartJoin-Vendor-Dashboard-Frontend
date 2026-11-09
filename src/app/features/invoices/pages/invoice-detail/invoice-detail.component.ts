import { ChangeDetectionStrategy, Component, LOCALE_ID, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { InvoiceBuyer, InvoiceDetail } from '../../models/invoice.model';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { invoiceItemColumns, invoiceStatusLabels, invoiceStatusVariant } from '../invoice-views';

@Component({
  selector: 'app-invoice-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MoneyPipe,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  templateUrl: './invoice-detail.component.html',
})
export class InvoiceDetailComponent {
  private readonly api = inject(InvoicesApiService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly refresh = new Subject<void>();

  readonly invoice = signal<InvoiceDetail | null>(null);
  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly itemColumns = translatedComputed(() => invoiceItemColumns(this.i18n));
  readonly statusLabels = translatedComputed(() => invoiceStatusLabels(this.i18n));
  readonly statusVariant = invoiceStatusVariant;

  constructor() {
    const route = inject(ActivatedRoute);
    combineLatest([route.paramMap, this.refresh.pipe(startWith(undefined))])
      .pipe(
        switchMap(([params]) => {
          this.invoice.set(null);
          this.status.set('loading');
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            return of({ status: 'not-found' as const, invoice: null });
          }

          return this.api.show(id).pipe(
            map((invoice) =>
              invoice
                ? { status: 'ready' as const, invoice }
                : { status: 'not-found' as const, invoice: null },
            ),
            catchError((error: ApiError) => {
              this.errorMessage.set(error.message || 'errors.generic');
              return of({
                status: error.statusCode === 404 ? ('not-found' as const) : ('error' as const),
                invoice: null,
              });
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ status, invoice }) => {
        this.invoice.set(invoice);
        this.status.set(status);
      });
  }

  reload(): void {
    this.refresh.next();
  }

  backToList(): void {
    void this.router.navigate(['/invoices']);
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(
      value,
      this.locale,
      'medium',
      this.i18n.instant('invoices.emptyValue'),
    );
  }

  buyerRegionLine(buyer: InvoiceBuyer): string {
    return [buyer.city, buyer.state, buyer.postal_code, buyer.country].filter(Boolean).join(', ');
  }
}

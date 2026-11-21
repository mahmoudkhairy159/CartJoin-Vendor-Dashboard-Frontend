import type { Subscription } from 'rxjs';
import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { Tax } from '../../models/tax.model';
import { TaxesApiService } from '../../services/taxes-api.service';

/**
 * One tax rate — `GET taxes/{id}` (`Modules/Tax/routes/vendor-api.php`).
 * Cross-tenant ownership returns 404, never 403 (`TaxController::show`).
 */
@Component({
  selector: 'app-tax-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
  ],
  templateUrl: './tax-detail.component.html',
  styleUrl: './tax-detail.component.scss',
})
export class TaxDetailComponent {
  private readonly api = inject(TaxesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private recordRead?: Subscription;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly tax = signal<Tax | null>(null);
  readonly taxId = signal<number | null>(null);

  readonly dash = translatedComputed(() => this.i18n.instant('taxes.emptyValue'));

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.taxId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.taxId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/taxes']);
  }

  private load(id: number): void {
    this.recordRead?.unsubscribe();

    this.status.set('loading');

    this.recordRead = this.api
      .show(id)
      .pipe(
        tap((found) => {
          if (!found) {
            this.status.set('not-found');
            return;
          }
          this.tax.set(found);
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

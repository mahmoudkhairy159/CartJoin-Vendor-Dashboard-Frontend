import { ImageThumbnailComponent } from '@shared/components/image-thumbnail/image-thumbnail.component';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { ListPageController } from '@shared/utils/list-page';
import { VendorBrand } from '../../models/brand.model';
import { BrandsApiService, BrandListQuery } from '../../services/brands-api.service';

/**
 * Read-only brand catalog — `GET /brands`
 * (`Modules/Brand/routes/vendor-api.php`), dual-scoped server-side.
 *
 * `BrandController::index` merges `['isActive' => 1, 'tenantId' => …]` and
 * **does** merge `search`, so the filter bar search is real here (unlike
 * taxes). No create/edit actions: the vendor surface is browse-only.
 */
@Component({
  selector: 'app-brand-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImageThumbnailComponent,
    RowActionComponent,
    TranslatePipe,
    MatButtonModule,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    ListPageComponent,
  ],
  templateUrl: './brand-list.component.html',
})
export class BrandListComponent implements OnInit {
  private readonly api = inject(BrandsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  private list!: ListPageController<VendorBrand>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }

  readonly columns = translatedComputed<readonly DataTableColumn<VendorBrand>[]>(() => {
    const dash = this.i18n.instant('brands.emptyValue');

    return [
      { key: 'id', header: this.i18n.instant('table.columns.id'), cell: (row) => String(row.id) },
      { key: 'image', header: this.i18n.instant('imagePreview.column') },
      { key: 'name', header: this.i18n.instant('brands.columns.name') },
      { key: 'slug', header: this.i18n.instant('brands.columns.slug') },
      {
        key: 'website_url',
        header: this.i18n.instant('brands.columns.website'),
        cell: (row) => row.website_url || dash,
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  ngOnInit(): void {
    this.list = new ListPageController<VendorBrand>(
      { fetch: (query) => this.api.list(query as BrandListQuery) },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: VendorBrand): (string | number)[] {
    return ['/brands', row.id];
  }
}

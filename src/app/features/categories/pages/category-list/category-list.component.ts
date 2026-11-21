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
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ListPageComponent } from '@shared/components/list-page/list-page.component';
import { ListPageController } from '@shared/utils/list-page';
import { VendorCategory } from '../../models/category.model';
import { CategoriesApiService, CategoryListQuery } from '../../services/categories-api.service';

/**
 * Read-only category catalog — `GET /category/categories`
 * (`Modules/Category/routes/vendor-api.php`), dual-scoped server-side.
 * Browse-only: the vendor surface has no create/edit verbs.
 */
@Component({
  selector: 'app-category-list',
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
    EntityLinkComponent,
    ListPageComponent,
  ],
  templateUrl: './category-list.component.html',
})
export class CategoryListComponent implements OnInit {
  private readonly api = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  private list!: ListPageController<VendorCategory>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }

  readonly columns = translatedComputed<readonly DataTableColumn<VendorCategory>[]>(() => {
    const dash = this.i18n.instant('categories.emptyValue');

    return [
      { key: 'id', header: this.i18n.instant('table.columns.id'), cell: (row) => String(row.id) },
      { key: 'image', header: this.i18n.instant('imagePreview.column') },
      { key: 'name', header: this.i18n.instant('categories.columns.name') },
      { key: 'slug', header: this.i18n.instant('categories.columns.slug') },
      {
        key: 'parent_id',
        header: this.i18n.instant('categories.columns.parent'),
        cell: (row) =>
          row.parent?.name ?? row.parent_name ?? (row.parent_id === null ? dash : `#${row.parent_id}`),
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  ngOnInit(): void {
    this.list = new ListPageController<VendorCategory>(
      { fetch: (query) => this.api.list(query as CategoryListQuery) },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: VendorCategory): (string | number)[] {
    return ['/categories', row.id];
  }
}

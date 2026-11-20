import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, finalize, forkJoin, of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { ReferenceSurfacePermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Paginated } from '@core/models/paginated.model';
import { DataTableColumn, DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailTabContentDirective } from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailTabDescriptor } from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailTabsComponent } from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import { ListStatus } from '@shared/utils/list-page';
import { CORE_CONFIG_PERMISSIONS } from '../../core-config.permissions';
import { Color } from '../../models/color.model';
import { CoreConfigEntry, CoreConfigMap } from '../../models/core-config.model';
import { Tag } from '../../models/tag.model';
import { ColorsApiService } from '../../services/colors-api.service';
import { ConfigsApiService } from '../../services/configs-api.service';
import { TagsApiService } from '../../services/tags-api.service';

/** One flattened setting row for the storefront-settings table. */
export interface ConfigRow {
  key: string;
  /** Localized, human-readable setting name — never the raw key. */
  label: string;
  value: string;
}

/**
 * Read-only "Store Configuration" reference page for
 * `Modules/Core/routes/vendor-api.php`'s three reference-data endpoints
 * (`configs`, `colors`, `tags`) — platform-wide data with no dedicated
 * frontend surface elsewhere.
 *
 * The three sections render as **horizontal tabs** (one per group, count in
 * the label), permission-filtered by the shared tabs component: a vendor
 * missing one of the backend's `vendorPermission:vendor.{colors,tags,configs}.show`
 * keys simply gets no tab for it. Within a tab, each section loads
 * independently and a failure is a retryable error, never an empty state.
 *
 * Storefront settings are **localized per row**: the Key column shows a
 * translated setting name (`coreConfig.configs.labels.<key>`), falling back to
 * the backend's English `display_name`, then the raw key — the raw key itself
 * never renders.
 *
 * **Deferred**: wiring these into the product variant/attribute forms as a
 * color/tag picker is out of scope here (`src/app/features/products/**` is
 * owned by a parallel work stream) — `ColorsApiService`/`TagsApiService` are
 * built ready for that follow-up (see this feature's services/ folder).
 */
@Component({
  selector: 'app-core-config',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DataTableComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './core-config.component.html',
  styleUrl: './core-config.component.scss',
})
export class CoreConfigComponent {
  private readonly configsApi = inject(ConfigsApiService);
  private readonly colorsApi = inject(ColorsApiService);
  private readonly tagsApi = inject(TagsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);

  readonly permissionsMap = CORE_CONFIG_PERMISSIONS;

  readonly status = signal<ListStatus>('loading');
  readonly errorMessage = signal('errors.generic');

  /** Per-section load failure (e.g. a 403 for a permission this vendor lacks), independent of the others. */
  readonly configsFailed = signal(false);
  readonly colorsFailed = signal(false);
  readonly tagsFailed = signal(false);
  readonly colorsLoading = signal(false);
  readonly tagsLoading = signal(false);

  private readonly configs = signal<CoreConfigMap>({});
  readonly colorPage = signal<Paginated<Color> | null>(null);
  readonly tagPage = signal<Paginated<Tag> | null>(null);
  readonly colorsTotal = computed(() => this.colorPage()?.pagination.total ?? 0);
  readonly tagsTotal = computed(() => this.tagPage()?.pagination.total ?? 0);

  /** One tab per group; the shared tabs component filters by permission. */
  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    {
      id: 'configs',
      labelKey: 'coreConfig.configs.title',
      icon: 'ri-settings-3-line',
      count: this.configRows().length,
      permission: this.permissionsMap.configsShow,
    },
    {
      id: 'colors',
      labelKey: 'coreConfig.colors.title',
      icon: 'ri-palette-line',
      count: this.colorsTotal(),
      permission: this.permissionsMap.colorsShow,
    },
    {
      id: 'tags',
      labelKey: 'coreConfig.tags.title',
      icon: 'ri-price-tag-3-line',
      count: this.tagsTotal(),
      permission: this.permissionsMap.tagsShow,
    },
  ]);

  /**
   * Re-derived through `translatedComputed` so the localized setting names
   * follow a language switch without a refetch.
   */
  readonly configRows = translatedComputed<ConfigRow[]>(() => {
    this.i18n.language();
    return Object.entries(this.configs()).map(([key, entry]) => ({
      key,
      label: this.configLabel(key, entry),
      value: formatConfigValue(entry?.value),
    }));
  });

  readonly colorColumns = translatedComputed<readonly DataTableColumn<Color>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), cell: (row) => String(row.id) },
    { key: 'code', header: this.i18n.instant('coreConfig.colors.columns.code') },
    { key: 'title', header: this.i18n.instant('coreConfig.colors.columns.title') },
  ]);

  readonly tagColumns = translatedComputed<readonly DataTableColumn<Tag>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), cell: (row) => String(row.id) },
    { key: 'name', header: this.i18n.instant('coreConfig.tags.columns.name') },
    {
      key: 'is_active',
      header: this.i18n.instant('coreConfig.tags.columns.active'),
      cell: (row) =>
        this.i18n.instant(row.is_active ? 'coreConfig.tags.active' : 'coreConfig.tags.inactive'),
    },
  ]);

  readonly configColumns = translatedComputed<readonly DataTableColumn<ConfigRow>[]>(() => [
    {
      key: 'label',
      header: this.i18n.instant('coreConfig.configs.columns.setting'),
      cell: (row) => row.label,
    },
    { key: 'value', header: this.i18n.instant('coreConfig.configs.columns.value') },
  ]);

  constructor() {
    this.load();
  }

  retry(): void {
    this.load();
  }

  changeColorPage({ page, per_page }: PaginatorPageEvent): void {
    this.changeReferencePage(
      this.permissionsMap.colorsShow, this.colorPage, this.colorsLoading, this.colorsFailed,
      () => this.colorsApi.list(offsetPageParams(page, per_page)),
    );
  }

  changeTagPage({ page, per_page }: PaginatorPageEvent): void {
    this.changeReferencePage(
      this.permissionsMap.tagsShow, this.tagPage, this.tagsLoading, this.tagsFailed,
      () => this.tagsApi.list(offsetPageParams(page, per_page)),
    );
  }

  /**
   * The localized setting name: the `coreConfig.configs.labels.<key>` map
   * first (real en/ar copy owned here), then the backend's English
   * `display_name`, then the raw key. `instant()` echoes an unknown key back,
   * which is exactly the miss signal.
   */
  configLabel(key: string, entry: CoreConfigEntry | undefined): string {
    const labelKey = `coreConfig.configs.labels.${key}`;
    const translated = this.i18n.instant(labelKey);
    if (translated !== labelKey) {
      return translated;
    }
    const displayName = entry?.['display_name'];
    if (typeof displayName === 'string' && displayName.trim() !== '') {
      return displayName;
    }
    return key;
  }

  private load(): void {
    const colors = this.colorPage()?.pagination;
    const tags = this.tagPage()?.pagination;
    this.status.set('loading');
    this.configsFailed.set(false);
    this.colorsFailed.set(false);
    this.tagsFailed.set(false);

    forkJoin({
      configs: this.loadSection(
        this.permissionsMap.configsShow,
        () => this.configsApi.index(),
        () => this.configsFailed.set(true),
      ),
      colors: this.loadSection(
        this.permissionsMap.colorsShow,
        () => this.colorsApi.list(offsetPageParams(colors?.current_page, colors?.per_page)),
        () => this.colorsFailed.set(true),
      ),
      tags: this.loadSection(
        this.permissionsMap.tagsShow,
        () => this.tagsApi.list(offsetPageParams(tags?.current_page, tags?.per_page)),
        () => this.tagsFailed.set(true),
      ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ configs, colors, tags }) => {
        this.configs.set(configs ?? {});
        this.colorPage.set(colors ?? null);
        this.tagPage.set(tags ?? null);

        if (this.configsFailed() && this.colorsFailed() && this.tagsFailed()) {
          this.errorMessage.set('errors.generic');
          this.status.set('error');
        } else {
          this.status.set('ready');
        }
      });
  }

  private changeReferencePage<T>(
    permission: ReferenceSurfacePermissionKey,
    page: WritableSignal<Paginated<T> | null>,
    loading: WritableSignal<boolean>,
    failed: WritableSignal<boolean>,
    request: () => Observable<Paginated<T> | undefined>,
  ): void {
    if (loading()) return;

    loading.set(true);
    failed.set(false);
    this.loadSection(permission, request, () => failed.set(true))
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => loading.set(false)))
      .subscribe((result) => {
        if (result) page.set(result);
      });
  }

  private loadSection<T>(
    key: ReferenceSurfacePermissionKey,
    request: () => Observable<T>,
    markFailed: () => void,
  ): Observable<T | null> {
    if (!this.permissions.has(this.session.vendorAdmin()?.role, key)) {
      return of(null);
    }

    return request().pipe(
      catchError(() => {
        markFailed();
        return of(null);
      }),
    );
  }
}

function formatConfigValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

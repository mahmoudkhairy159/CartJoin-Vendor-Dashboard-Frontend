import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, forkJoin, of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ReferenceSurfacePermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableColumn, DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ListStatus } from '@shared/utils/list-page';
import { CORE_CONFIG_PERMISSIONS } from '../../core-config.permissions';
import { Color } from '../../models/color.model';
import { CoreConfigMap } from '../../models/core-config.model';
import { Tag } from '../../models/tag.model';
import { ColorsApiService } from '../../services/colors-api.service';
import { ConfigsApiService } from '../../services/configs-api.service';
import { TagsApiService } from '../../services/tags-api.service';

/** One flattened `key: value` row for the config table. */
export interface ConfigRow {
  key: string;
  value: string;
}

const REFERENCE_PAGE_SIZE = 200;

/**
 * Read-only "Store Configuration" reference page for
 * `Modules/Core/routes/vendor-api.php`'s three reference-data endpoints
 * (`configs`, `colors`, `tags`) — platform-wide data with no dedicated
 * frontend surface elsewhere. Each section is independently permission-gated
 * (`vendorPermission:vendor.{colors,tags,configs}.show` on the backend), so a
 * vendor missing one of the three keys still sees the others.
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
    AlertComponent,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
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

  private readonly configs = signal<CoreConfigMap>({});
  private readonly colors = signal<Color[]>([]);
  private readonly tags = signal<Tag[]>([]);

  readonly configRows = computed<ConfigRow[]>(() =>
    Object.entries(this.configs()).map(([key, entry]) => ({
      key,
      value: formatConfigValue(entry?.value),
    })),
  );

  readonly colorItems = computed(() => this.colors());
  readonly tagItems = computed(() => this.tags());

  /**
   * What the server says exists. These sections fetch one fixed page and
   * render no pager, so anything past {@link REFERENCE_PAGE_SIZE} would be
   * invisible — the templates surface a notice instead of dropping it.
   */
  readonly colorsTotal = signal(0);
  readonly tagsTotal = signal(0);
  readonly colorsCapped = computed(() => this.colorsTotal() > this.colorItems().length);
  readonly tagsCapped = computed(() => this.tagsTotal() > this.tagItems().length);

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
    { key: 'key', header: this.i18n.instant('coreConfig.configs.columns.key') },
    { key: 'value', header: this.i18n.instant('coreConfig.configs.columns.value') },
  ]);

  constructor() {
    this.load();
  }

  retry(): void {
    this.load();
  }

  private load(): void {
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
        () => this.colorsApi.list({ per_page: REFERENCE_PAGE_SIZE }),
        () => this.colorsFailed.set(true),
      ),
      tags: this.loadSection(
        this.permissionsMap.tagsShow,
        () => this.tagsApi.list({ per_page: REFERENCE_PAGE_SIZE }),
        () => this.tagsFailed.set(true),
      ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ configs, colors, tags }) => {
        this.configs.set(configs ?? {});
        this.colors.set(colors?.items ?? []);
        this.colorsTotal.set(colors?.pagination.total ?? colors?.items.length ?? 0);
        this.tags.set(tags?.items ?? []);
        this.tagsTotal.set(tags?.pagination.total ?? tags?.items.length ?? 0);

        if (this.configsFailed() && this.colorsFailed() && this.tagsFailed()) {
          this.errorMessage.set('errors.generic');
          this.status.set('error');
        } else {
          this.status.set('ready');
        }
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

import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { Workspace, WorkspacePage, WorkspaceStore } from '@core/auth/workspace.store';
import { WorkspacesApiService } from '@core/auth/workspaces-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { ThemeService } from '@core/preferences/theme.service';
import { NavSearchComponent } from '@layout/nav-search/nav-search.component';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { flattenNavLinks } from '@layout/navigation/nav-tree.utils';
import { NotificationBellComponent } from '@layout/notification-bell/notification-bell.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';
import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';
import { personInitials } from '@shared/utils/person-initials';

/**
 * Tagus `common/header/header.component.html` — burger, apps launcher, search
 * pill, circular icon buttons and stacked profile trigger; structurally
 * identical to the admin dashboard's header (`.header-toolbar` grid, "View
 * all" launcher footer, chevron profile trigger), with the vendor's
 * workspace scope picker in the tenant-selector slot. There is deliberately
 * no date chip — the admin header does not carry one. Demo photography, flag
 * assets and fake email/notification rows are not ported; the dropdown chrome
 * is Tagus's `.menu-dropdown`, filled with real routes or an empty state.
 * Dark mode uses Tagus's `component-dark-theme` class on the header itself
 * (`body.dark-theme` still drives the rest of the app).
 */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    AppImageComponent,
    MatMenuModule,
    MatButtonModule,
    RouterLink,
    TranslatePipe,
    LanguageSwitcherComponent,
    NavSearchComponent,
    NotificationBellComponent,
  ],
  template: `
    <header
      class="header-area bg-white border-bottom-radius box-shadow"
      [class.active]="collapse.collapsed()"
      [class.component-dark-theme]="theme.state().appearance === 'dark'"
    >
      <div class="header-toolbar">
        <div class="header-left-side d-flex align-items-center">
          <button
            type="button"
            id="header-sidebar-toggle"
            class="burger-menu"
            [class.active]="collapse.collapsed()"
            aria-controls="app-sidebar-panel"
            [attr.aria-haspopup]="collapse.drawerViewport() ? 'dialog' : null"
            [attr.aria-expanded]="
              collapse.drawerViewport() ? collapse.collapsed() : !collapse.collapsed()
            "
            [attr.aria-label]="'nav.toggleSidebar' | translate"
            (click)="collapse.toggle()"
          >
            <span class="top-bar"></span>
            <span class="middle-bar"></span>
            <span class="bottom-bar"></span>
          </button>

          <button
            type="button"
            mat-icon-button
            class="menu-btn rounded-circle p-0 border-none position-relative"
            [matMenuTriggerFor]="appsMenu"
            (menuOpened)="onLauncherOpened()"
            [attr.aria-label]="'nav.apps' | translate"
          >
            <i class="ri-apps-2-line" aria-hidden="true"></i>
          </button>
          <mat-menu class="apps-launcher" #appsMenu="matMenu" xPosition="after">
            @if (appShortcuts().length > 20) {
              <div
                class="apps-launcher__search"
                role="presentation"
                (click)="$event.stopPropagation()"
                (keydown)="onLauncherSearchKey($event)"
              >
                <input
                  #launcherSearch
                  type="search"
                  [value]="launcherQuery()"
                  [attr.aria-label]="'nav.searchAllPages' | translate"
                  [placeholder]="'nav.searchAllPages' | translate"
                  (input)="launcherQuery.set($any($event.target).value)"
                />
              </div>
            }
            @for (group of launcherGroups(); track group.section) {
              <div
                class="apps-launcher__group"
                role="group"
                [attr.aria-label]="group.section | translate"
              >
                <p class="apps-launcher__heading">{{ group.section | translate }}</p>
                @for (item of group.items; track item.route) {
                  <a
                    mat-menu-item
                    class="apps-launcher__item"
                    [routerLink]="item.route"
                    [title]="item.label | translate"
                  >
                    <i [class]="item.icon" aria-hidden="true"></i>
                    <span>{{ item.label | translate }}</span>
                  </a>
                }
              </div>
            } @empty {
              <p class="apps-launcher__empty" role="status">
                {{ 'nav.noJumpResults' | translate }}
              </p>
            }
          </mat-menu>

          <!-- Tagus's search box, wired as a jump-to-page control (no global
               search endpoint exists on the vendor guard). -->
          <app-nav-search />
        </div>

        <ul class="header-right-side d-flex align-items-center mt-0 mb-0">
          <li>
            <app-language-switcher variant="toggle" />
          </li>

          <li>
            <!--
              Was a hardcoded empty Tagus demo dropdown; now the real
              /me/notifications bell, fed by the polling NotificationTransport.
            -->
            <app-notification-bell />
          </li>

          <li>
            <button
              type="button"
              mat-icon-button
              class="btn p-0 border-none rounded-circle position-relative"
              (click)="theme.toggleAppearance()"
              [attr.aria-label]="
                (theme.state().appearance === 'dark' ? 'appearance.useLight' : 'appearance.useDark')
                  | translate
              "
            >
              <i
                [class]="theme.state().appearance === 'dark' ? 'ri-sun-line' : 'ri-moon-line'"
                aria-hidden="true"
              ></i>
            </button>
          </li>

          @if (activeWorkspace(); as workspace) {
            <li class="header-store-item">
              <!-- Opening the menu refreshes the approved list, even with one known workspace. -->
              <button
                type="button"
                mat-button
                class="store-chip"
                data-testid="header-store-name"
                [attr.title]="workspace.name"
                [matMenuTriggerFor]="workspaceMenu"
                (menuOpened)="onWorkspaceMenuOpened()"
              >
                <i class="ri-store-2-line" aria-hidden="true"></i>
                <span class="store-chip__label" dir="auto">{{ workspace.name }}</span>
                <i class="ri-arrow-down-s-line" aria-hidden="true"></i>
              </button>
              <mat-menu #workspaceMenu="matMenu" class="workspace-menu-dropdown" xPosition="before">
                <!-- role="none" on the list chrome: a ul/li between
                       MatMenu's role="menu" and its items would break the
                       menu's ownership of them. The markup stays because the
                       panel's styles (styles/_overlays.scss) are keyed on it,
                       and that file belongs to another change. -->
                <ul class="m-0" role="none" [attr.aria-busy]="workspacesLoading()">
                  @for (item of workspaces(); track item.tenantId) {
                    <li role="none">
                      <button
                        mat-menu-item
                        type="button"
                        role="menuitemradio"
                        class="workspace-menu-item"
                        [attr.data-testid]="'workspace-menu-item-' + item.tenantId"
                        [attr.aria-checked]="item.tenantId === workspace.tenantId"
                        [class.active]="item.tenantId === workspace.tenantId"
                        [disabled]="workspacesLoading() || switchingWorkspace()"
                        (click)="selectWorkspace(item)"
                      >
                        <i class="ri-store-2-line" aria-hidden="true"></i>
                        <bdi>{{ item.name }}</bdi>
                        @if (item.tenantId === workspace.tenantId) {
                          <!-- Decorative: the aria-checked above is what a
                                 screen reader reads, so the tick must not be
                                 announced a second time as "check line". -->
                          <i
                            class="ri-check-line workspace-menu-item__check"
                            aria-hidden="true"
                          ></i>
                        }
                      </button>
                    </li>
                  }

                  @if (workspaceStore.workspacePage()?.pagination; as page) {
                    @if (page.current_page > 1) {
                      <li role="none">
                        <button mat-menu-item type="button" [disabled]="workspacesLoading()"
                          (click)="moveWorkspacePage($event, page.current_page - 1)">
                          {{ 'nav.workspaceSwitcher.previousPage' | translate }}
                        </button>
                      </li>
                    }
                    @if (page.current_page < page.last_page) {
                      <li role="none">
                        <button mat-menu-item type="button" [disabled]="workspacesLoading()"
                          (click)="moveWorkspacePage($event, page.current_page + 1)">
                          {{ 'nav.workspaceSwitcher.nextPage' | translate }}
                        </button>
                      </li>
                    }
                  }

                  @if (workspacesLoading()) {
                    <li role="none">
                      <p
                        class="workspace-menu-state"
                        role="status"
                        data-testid="workspace-menu-loading"
                      >
                        {{ 'nav.workspaceSwitcher.loading' | translate }}
                      </p>
                    </li>
                  } @else if (workspacesError()) {
                    <li role="none">
                      <div
                        class="workspace-menu-state workspace-menu-state--error"
                        role="alert"
                        data-testid="workspace-menu-error"
                      >
                        <span>{{ 'nav.workspaceSwitcher.error' | translate }}</span>
                        <button
                          type="button"
                          class="workspace-menu-state__retry"
                          data-testid="workspace-menu-retry"
                          (click)="retryWorkspaces($event)"
                        >
                          {{ 'actions.retry' | translate }}
                        </button>
                      </div>
                    </li>
                  } @else if (workspacesEmpty()) {
                    <li role="none">
                      <p
                        class="workspace-menu-state"
                        role="status"
                        data-testid="workspace-menu-empty"
                      >
                        {{ 'nav.workspaceSwitcher.empty' | translate }}
                      </p>
                    </li>
                  }
                </ul>
              </mat-menu>
            </li>
          }

          <li class="header-profile-item">
            <button
              type="button"
              class="profile-btn main-color border-none position-relative"
              [title]="displayName()"
              data-testid="profile-trigger"
              [matMenuTriggerFor]="profileMenu"
              [attr.aria-label]="'nav.account' | translate"
            >
              <span class="profile-avatar rounded-circle" aria-hidden="true">
                @if (avatarUrl(); as url) {
                  <img appImage [appImagePriority]="true" [src]="url" alt="" (error)="onAvatarError(url)" />
                } @else {
                  {{ initials() }}
                }
              </span>
              <!-- Block spans inherit the page direction so name and role share
                   one start edge; the inner <bdi> isolates a Latin name without
                   re-aligning its line (a bare <bdi> flex item is dir="auto"). -->
              <span class="profile-copy">
                <span class="profile-name"><bdi>{{ displayName() }}</bdi></span>
                <span class="profile-role"><bdi>{{ roleName() }}</bdi></span>
              </span>
              <i class="ri-arrow-down-s-line profile-chevron" aria-hidden="true"></i>
            </button>

            <mat-menu #profileMenu="matMenu" class="profile-menu-dropdown" xPosition="before">
              <ul class="m-0">
                <li>
                  <a routerLink="/profile">
                    <i class="ri-user-3-line" aria-hidden="true"></i>
                    {{ 'accountSettings.title' | translate }}
                  </a>
                </li>
                <li>
                  <a routerLink="/auth/logout">
                    <i class="ri-shut-down-line" aria-hidden="true"></i>
                    {{ 'auth.logout' | translate }}
                  </a>
                </li>
              </ul>
            </mat-menu>
          </li>
        </ul>
      </div>
    </header>
  `,
  styles: `
    .store-chip {
      display: inline-flex;
      align-items: center;
      gap: var(--appSpace2);
      padding-inline: var(--appSpace2);
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      color: var(--appHeadingColor);
      font-size: var(--appTextSmall);
      font-weight: 500;
      white-space: nowrap;
    }

    .store-chip i {
      color: var(--appMutedTextColor);
      font-size: var(--appIconSize);
      inline-size: var(--appIconSize);
      flex: none;
    }

    .store-chip__label {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `,
})
export class HeaderComponent {
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);
  readonly i18n = inject(I18nService);
  readonly session = inject(SessionStore);
  readonly workspaceStore = inject(WorkspaceStore);
  private readonly router = inject(Router);

  private readonly permissions = inject(PermissionService);
  private readonly workspacesApi = inject(WorkspacesApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  constructor() {
    // `--workspace-menu-width` is written onto the document root (the panel is
    // portaled there), so it outlives this component unless it is removed:
    // a header destroyed on sign-out used to leave the value behind for the
    // next session's panel to inherit at the previous operator's width.
    this.destroyRef.onDestroy(() =>
      document.documentElement.style.removeProperty('--workspace-menu-width'),
    );
  }

  readonly activeWorkspace = this.workspaceStore.activeWorkspace;
  readonly workspaces = this.workspaceStore.availableWorkspaces;

  /** In-menu states for the workspace switcher (loading / failed refresh / switching). */
  readonly workspacesLoading = signal(false);
  readonly switchingWorkspace = signal(false);
  readonly workspacesError = signal(false);
  /** The last refresh came back with no approved marketplaces at all. */
  readonly workspacesEmpty = signal(false);

  /**
   * The workspace switcher's `mat-menu` panel is portaled to the CDK overlay
   * container at the document root, not nested under the trigger button, so
   * it can't inherit a locally-scoped CSS variable. Measuring the trigger on
   * open and writing `--workspace-menu-width` onto the root element is the
   * simplest way to make the panel match the button's actual rendered width
   * (which varies with the workspace name) instead of a guessed fixed value.
   *
   * Opening also re-reads the approved list: approval happens on the
   * marketplace's side and nothing pushes it here, so a list loaded once at
   * sign-in can be hours stale by the time the operator goes looking for a
   * marketplace they were just approved on.
   */
  onWorkspaceMenuOpened(): void {
    const trigger = this.elementRef.nativeElement.querySelector(
      '[data-testid="header-store-name"]',
    );
    if (trigger) {
      const width = Math.max(trigger.getBoundingClientRect().width, 180);
      document.documentElement.style.setProperty('--workspace-menu-width', `${width}px`);
    }

    this.loadWorkspaces();
  }

  retryWorkspaces(event: Event): void {
    // Without this the click closes the menu before the retry can show.
    event.stopPropagation();
    this.loadWorkspaces(this.workspaceStore.workspacePage()?.pagination.current_page);
  }

  moveWorkspacePage(event: Event, page: number): void {
    event.stopPropagation();
    this.loadWorkspaces(page);
  }

  async selectWorkspace(workspace: Workspace): Promise<void> {
    if (
      this.workspacesLoading() ||
      this.switchingWorkspace() ||
      workspace.tenantId === this.workspaceStore.activeTenantId()
    ) {
      return;
    }

    // Let the current screen's unsaved-changes guard run under the old scope.
    // Leaving the shell also destroys its forms, dialogs and in-flight reads.
    this.switchingWorkspace.set(true);
    try {
      if (
        !(await this.router.navigateByUrl('/auth/select-workspace', { skipLocationChange: true }))
      ) {
        return;
      }

      this.workspaceStore.selectWorkspace(workspace.tenantId);
      await this.router.navigateByUrl('/', { replaceUrl: true });
      this.toast.success(
        this.i18n.instant('nav.workspaceSwitcher.switched', { name: workspace.name }),
      );
    } finally {
      this.switchingWorkspace.set(false);
    }
  }

  private loadWorkspaces(page = 1): void {
    if (this.workspacesLoading() || this.switchingWorkspace()) {
      return;
    }

    this.workspacesLoading.set(true);
    this.workspacesError.set(false);
    this.workspacesApi
      .list(page, 20, this.workspaceStore.activeTenantId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.workspacesLoading.set(false);
          if (result.pagination.total > 0 && result.pagination.current_page > result.pagination.last_page) {
            this.loadWorkspaces(result.pagination.last_page);
            return;
          }
          this.workspacesEmpty.set(result.pagination.total === 0);

          const active = this.workspaceStore.activeTenantId();
          if (result.selectedWorkspace?.tenantId !== active && !result.items.some(({ tenantId }) => tenantId === active)) {
            void this.leaveRevokedWorkspace(result);
            return;
          }

          this.workspaceStore.setWorkspacePage(result);
        },
        error: () => {
          // The already-loaded list stays on screen; only the refresh failed.
          this.workspacesError.set(true);
          this.workspacesEmpty.set(false);
          this.workspacesLoading.set(false);
        },
      });
  }

  private async leaveRevokedWorkspace(result: WorkspacePage): Promise<void> {
    const next = result.pagination.total === 0 ? '/auth/no-workspace' : '/auth/select-workspace';
    if (!(await this.router.navigateByUrl(next, { replaceUrl: true }))) {
      return;
    }

    this.workspaceStore.setWorkspacePage(result);
    if (this.workspaceStore.hasWorkspace()) {
      await this.router.navigateByUrl('/', { replaceUrl: true });
    }
  }

  readonly displayName = computed(() => this.session.vendorAdmin()?.name ?? '');
  readonly imageUrl = computed(() => this.session.vendorAdmin()?.image_url ?? null);
  /** The avatar URL that failed to load; a new session image retries. */
  private readonly brokenAvatarUrl = signal<string | null>(null);
  readonly avatarUrl = computed(() => {
    const url = this.imageUrl();
    return url && url !== this.brokenAvatarUrl() ? url : null;
  });
  readonly roleName = computed(() => this.session.vendorAdmin()?.role?.name ?? '');

  /**
   * Every permitted page, in navigation order — the launcher footer's
   * "View all" hands off to the dashboard, and the nav search covers the rest.
   */
  readonly appShortcuts = computed(() => {
    const role = this.session.vendorAdmin()?.role ?? null;
    return flattenNavLinks(NAV_ITEMS).filter((item) =>
      this.permissions.hasAny(role, item.permission),
    );
  });

  private readonly launcherSearch = viewChild<ElementRef<HTMLInputElement>>('launcherSearch');
  readonly launcherQuery = signal('');
  readonly launcherGroups = computed(() => {
    this.i18n.language();
    const query = this.launcherQuery().trim().toLocaleLowerCase();
    const groups = new Map<string, ReturnType<typeof flattenNavLinks>[number][]>();
    for (const item of this.appShortcuts()) {
      const text = `${this.i18n.instant(item.label)} ${this.i18n.instant(item.section)}`;
      if (query && !text.toLocaleLowerCase().includes(query)) continue;
      const items = groups.get(item.section) ?? [];
      items.push(item);
      groups.set(item.section, items);
    }
    return Array.from(groups, ([section, items]) => ({ section, items }));
  });

  onLauncherOpened(): void {
    this.launcherQuery.set('');
    // Focus search before Material's after-render first-item fallback. Arrow
    // keys then enter the menu and Escape returns focus to the trigger.
    queueMicrotask(() => this.launcherSearch()?.nativeElement.focus());
  }

  onLauncherSearchKey(event: KeyboardEvent): void {
    // Keep editing keys out of MatMenu's typeahead; Escape and arrows still
    // belong to the menu so dismissal and keyboard navigation remain native.
    if (!['Escape', 'Tab', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.stopPropagation();
    }
  }

  readonly initials = computed(() => personInitials(this.displayName()));

  onAvatarError(url: string): void {
    this.brokenAvatarUrl.set(url);
  }
}

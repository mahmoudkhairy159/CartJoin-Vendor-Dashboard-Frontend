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
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { Workspace, WorkspaceStore } from '@core/auth/workspace.store';
import { WorkspacesApiService } from '@core/auth/workspaces-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { NavItem } from '@core/models/nav-item.model';
import { ThemeService } from '@core/preferences/theme.service';
import { NavSearchComponent } from '@layout/nav-search/nav-search.component';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { NotificationBellComponent } from '@layout/notification-bell/notification-bell.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';
import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';
import { personInitials } from '@shared/utils/person-initials';

/**
 * Tagus `common/header/header.component.html` — burger, apps launcher, search
 * pill, circular icon buttons, date chip and stacked profile trigger. Demo
 * photography, flag assets and fake email/notification rows are not ported;
 * the dropdown chrome is Tagus's `.menu-dropdown`, filled with real routes or
 * an empty state. Dark mode uses Tagus's `component-dark-theme` class on the
 * header itself (`body.dark-theme` still drives the rest of the app).
 */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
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
      [class.right-sidebar]="theme.state().sidebarRight"
      [class.hide-sidebar]="theme.state().sidebarHidden"
      [class.dark-header]="theme.state().headerDark"
      [class.component-dark-theme]="theme.state().appearance === 'dark'"
      [class.card-borderd-theme]="theme.state().cardBorder"
      [class.card-border-radius]="!theme.state().cardRounded"
      [class.rtl-enabled]="i18n.direction() === 'rtl'"
    >
      <div class="d-md-flex align-items-center justify-content-space-between">
        <div class="header-left-side d-flex align-items-center">
          <button
            type="button"
            class="burger-menu"
            [class.active]="collapse.collapsed()"
            [attr.aria-pressed]="collapse.collapsed()"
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
            #appsTrigger="matMenuTrigger"
            [matMenuTriggerFor]="appsMenu"
            [attr.aria-label]="'nav.apps' | translate"
          >
            <i class="ri-apps-2-line" aria-hidden="true"></i>
          </button>
          <mat-menu class="menu-dropdown" #appsMenu="matMenu" xPosition="after">
            <div class="menu-header d-flex align-items-center justify-content-space-between">
              <h5 class="m-0">{{ 'nav.apps' | translate }}</h5>
            </div>
            <div class="menu-body">
              <div class="d-flex flex-wrap align-items-center">
                @for (item of appShortcuts(); track item.route) {
                  <a class="dropdown-item" [routerLink]="item.route">
                    <i [class]="item.icon" aria-hidden="true"></i>
                    <span class="d-block mb-0 fw-medium">{{ item.label | translate }}</span>
                  </a>
                }
              </div>
            </div>
            <div class="menu-footer">
              <!-- The launcher shows only the first few pages; the rest are one
                   search away, so the footer hands focus to the search box. -->
              <button
                type="button"
                class="menu-footer__search fw-medium position-relative"
                data-testid="apps-menu-search"
                (click)="focusSearch()"
              >
                {{ 'nav.searchAllPages' | translate }}
                <i class="ri-arrow-right-s-line" aria-hidden="true"></i>
              </button>
            </div>
          </mat-menu>

          <!-- Tagus's search box, wired as a jump-to-page control (no global
               search endpoint exists on the admin guard). -->
          <app-nav-search />
        </div>

        <ul class="header-right-side d-flex align-items-center mt-0 mb-0">
          <li>
            <app-language-switcher variant="menu" />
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
              <!--
                The acting tenant marketplace, so the operator can tell which
                one they're in at a glance — a vendor can be approved on more
                than one, so this is also the switcher when there's more than
                one to switch between.
              -->
              @if (workspaces().length > 1) {
                <button
                  type="button"
                  mat-button
                  class="store-chip fw-semibold border-none bg-transparent"
                  data-testid="header-store-name"
                  [matMenuTriggerFor]="workspaceMenu"
                  (menuOpened)="onWorkspaceMenuOpened()"
                >
                  <i class="ri-store-2-line" aria-hidden="true"></i>
                  {{ workspace.name }}
                  <i class="ri-arrow-down-s-line" aria-hidden="true"></i>
                </button>
                <mat-menu
                  #workspaceMenu="matMenu"
                  class="workspace-menu-dropdown"
                  xPosition="before"
                >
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
                          [disabled]="workspacesLoading()"
                          (click)="selectWorkspace(item)"
                        >
                          <i class="ri-store-2-line" aria-hidden="true"></i>
                          <span>{{ item.name }}</span>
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
              } @else {
                <span class="store-chip fw-semibold" data-testid="header-store-name">
                  <i class="ri-store-2-line" aria-hidden="true"></i>
                  {{ workspace.name }}
                </span>
              }
            </li>
          }

          <li class="header-date-item">
            <!-- Tagus draws this as a button; it is a label. -->
            <time
              class="date-btn header-date main-color fw-semibold position-relative"
              [attr.datetime]="isoDate"
              [attr.aria-label]="fullDate()"
              data-testid="header-date"
            >
              <i class="ri-calendar-line" aria-hidden="true"></i>
              {{ formattedDate() }}
            </time>
          </li>

          <li>
            <!-- A text button, not an icon button: the visible role and name
                 are the accessible name, so no aria-label overrides them. -->
            <button
              type="button"
              mat-button
              class="profile-btn header-profile-trigger main-color border-none bg-transparent position-relative"
              data-testid="profile-trigger"
              [matMenuTriggerFor]="profileMenu"
            >
              <span class="profile-avatar rounded-circle" aria-hidden="true">
                @if (imageUrl(); as url) {
                  <img [src]="url" alt="" />
                } @else {
                  {{ initials() }}
                }
              </span>
              <span class="profile-copy">
                <span class="profile-role">{{ roleName() }}</span>
                <span class="fw-semibold profile-name">{{ displayName() }}</span>
              </span>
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
      gap: 6px;
      padding: 6px 14px;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusPill);
      color: var(--appHeadingColor);
      font-size: 13px;
      white-space: nowrap;
    }

    .store-chip i {
      color: var(--appPositiveColor);
      font-size: 15px;
    }

    /* The switcher panel's own chrome lives in styles/_overlays.scss (it is
       portaled into the CDK overlay container). These three rows are new
       states that file does not know about yet; they are styled here — the
       same way notification-bell styles its own menu rows — because mat-menu
       content is still compiled with this component's encapsulation
       attributes, and nothing here restyles the ported .workspace-menu-item rows. */
    .workspace-menu-state {
      margin: 0;
      padding: 10px 14px;
      color: var(--appMutedTextColor);
      font-size: 13px;
      line-height: 1.5;
    }

    .workspace-menu-state--error {
      display: flex;
      align-items: center;
      gap: 8px;
      justify-content: space-between;
      color: var(--appNegativeColor);
    }

    .workspace-menu-state__retry {
      flex-shrink: 0;
      /* 44px touch-target floor (WCAG 2.1 AA), like the rows above it. */
      min-height: 44px;
      padding: 0 12px;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusButton);
      background-color: transparent;
      color: var(--appHeadingColor);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class HeaderComponent {
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);
  readonly i18n = inject(I18nService);
  readonly session = inject(SessionStore);
  readonly workspaceStore = inject(WorkspaceStore);

  private readonly permissions = inject(PermissionService);
  private readonly workspacesApi = inject(WorkspacesApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly today = new Date();
  private readonly appsTrigger = viewChild.required<MatMenuTrigger>('appsTrigger');
  private readonly navSearch = viewChild.required(NavSearchComponent);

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
    this.loadWorkspaces();
  }

  /**
   * Re-scoping every subsequent request is invisible on its own — the store
   * write is synchronous and the page keeps whatever it already fetched — so
   * the switch confirms itself with a toast naming the marketplace now in
   * scope. No confirm dialog: the action is reversible from the same menu and
   * frequent enough that a prompt would just be noise.
   *
   * The only genuinely pending state this control has is the list refresh, and
   * that is what disables the rows (`workspacesLoading`): picking from a list
   * that is about to be replaced is the one race worth blocking. The switch
   * itself has nothing to wait for.
   */
  selectWorkspace(workspace: Workspace): void {
    if (workspace.tenantId === this.workspaceStore.activeTenantId()) {
      return;
    }

    this.workspaceStore.selectWorkspace(workspace.tenantId);
    this.toast.success(
      this.i18n.instant('nav.workspaceSwitcher.switched', { name: workspace.name }),
    );
  }

  private loadWorkspaces(): void {
    if (this.workspacesLoading()) {
      return;
    }

    this.workspacesLoading.set(true);
    this.workspacesError.set(false);
    this.workspacesApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.workspacesLoading.set(false);
          this.workspacesEmpty.set(list.length === 0);

          // An empty result is reported, not applied: writing it to the store
          // would drop `activeTenantId` mid-session, and from then on
          // `tenant-identity.interceptor.ts` would send every request without
          // `X-Tenant-ID` (a 404 from the backend) without any navigation
          // happening to re-run `workspace.guard.ts`. The guard still handles
          // it properly at the next navigation.
          if (list.length === 0) {
            return;
          }

          // `setWorkspaces` keeps the persisted selection when it is still in
          // the list, so a refresh never silently moves the operator to a
          // different marketplace.
          this.workspaceStore.setWorkspaces(list);
        },
        error: () => {
          // The already-loaded list stays on screen; only the refresh failed.
          this.workspacesError.set(true);
          this.workspacesEmpty.set(false);
          this.workspacesLoading.set(false);
        },
      });
  }

  /** Machine-readable `datetime` for the header's date chip (`YYYY-MM-DD`). */
  readonly isoDate = toIsoDate(this.today);

  /**
   * `Intl` rather than `DatePipe`: Angular ships only `en` locale data, so the
   * pipe printed an English month under Arabic unless locale data is
   * registered per locale. The platform formatter needs no registration.
   */
  readonly formattedDate = computed(() =>
    new Intl.DateTimeFormat(this.i18n.language(), {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(this.today),
  );

  /** The weekday form, read out in full where the chip shows the short one. */
  readonly fullDate = computed(() =>
    new Intl.DateTimeFormat(this.i18n.language(), { dateStyle: 'full' }).format(this.today),
  );

  readonly displayName = computed(() => this.session.vendorAdmin()?.name ?? '');
  readonly imageUrl = computed(() => this.session.vendorAdmin()?.image_url ?? null);
  readonly roleName = computed(() => this.session.vendorAdmin()?.role?.name ?? '');

  /**
   * The first few permitted pages, in navigation order. Every permitted leaf
   * (some eighty) used to land here, which made the launcher a second, longer
   * sidebar; the rest are reachable through the search the footer focuses.
   */
  readonly appShortcuts = computed(() => {
    const role = this.session.vendorAdmin()?.role ?? null;
    return flattenNav(NAV_ITEMS)
      .filter((item) => item.route !== undefined && this.permissions.hasAny(role, item.permission))
      .slice(0, APP_SHORTCUT_LIMIT);
  });

  readonly initials = computed(() => personInitials(this.displayName()));

  focusSearch(): void {
    this.appsTrigger().closeMenu();
    this.navSearch().focus();
  }
}

export const APP_SHORTCUT_LIMIT = 8;

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function flattenNav(items: readonly NavItem[]): readonly NavItem[] {
  return items.flatMap((item) => (item.children?.length ? flattenNav(item.children) : [item]));
}

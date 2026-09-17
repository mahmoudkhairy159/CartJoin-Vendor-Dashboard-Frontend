import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { WorkspaceStore } from '@core/auth/workspace.store';
import { I18nService } from '@core/i18n/i18n.service';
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
                >
                  <i class="ri-store-2-line" aria-hidden="true"></i>
                  {{ workspace.name }}
                  <i class="ri-arrow-down-s-line" aria-hidden="true"></i>
                </button>
                <mat-menu
                  #workspaceMenu="matMenu"
                  class="workspace-menu-dropdown"
                  xPosition="before"
                  (menuOpened)="onWorkspaceMenuOpened()"
                >
                  <ul class="m-0">
                    @for (item of workspaces(); track item.tenantId) {
                      <li>
                        <button
                          type="button"
                          class="workspace-menu-item"
                          [class.active]="item.tenantId === workspace.tenantId"
                          (click)="workspaceStore.selectWorkspace(item.tenantId)"
                        >
                          <i class="ri-store-2-line" aria-hidden="true"></i>
                          <span>{{ item.name }}</span>
                          @if (item.tenantId === workspace.tenantId) {
                            <i class="ri-check-line workspace-menu-item__check" aria-hidden="true"></i>
                          }
                        </button>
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
  `,
})
export class HeaderComponent {
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);
  readonly i18n = inject(I18nService);
  readonly session = inject(SessionStore);
  readonly workspaceStore = inject(WorkspaceStore);

  private readonly permissions = inject(PermissionService);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly today = new Date();
  private readonly appsTrigger = viewChild.required<MatMenuTrigger>('appsTrigger');
  private readonly navSearch = viewChild.required(NavSearchComponent);

  readonly activeWorkspace = this.workspaceStore.activeWorkspace;
  readonly workspaces = this.workspaceStore.availableWorkspaces;

  /**
   * The workspace switcher's `mat-menu` panel is portaled to the CDK overlay
   * container at the document root, not nested under the trigger button, so
   * it can't inherit a locally-scoped CSS variable. Measuring the trigger on
   * open and writing `--workspace-menu-width` onto the root element is the
   * simplest way to make the panel match the button's actual rendered width
   * (which varies with the workspace name) instead of a guessed fixed value.
   */
  onWorkspaceMenuOpened(): void {
    const trigger = this.elementRef.nativeElement.querySelector('[data-testid="header-store-name"]');
    if (!trigger) {
      return;
    }
    const width = Math.max(trigger.getBoundingClientRect().width, 180);
    document.documentElement.style.setProperty('--workspace-menu-width', `${width}px`);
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

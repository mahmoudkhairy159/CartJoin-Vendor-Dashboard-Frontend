import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { ThemeService } from '@core/preferences/theme.service';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

/**
 * A permission-filtered {@link NavItem} carrying the two things the template
 * needs but the config cannot give it:
 *
 * - `id` — a stable, unique handle for the expand/collapse set. Labels are
 *   **not** unique (`nav.settlements` is both a group and a leaf under
 *   `Finance ▸ Earnings`), and the filtered node objects are rebuilt whenever
 *   the session's role changes, so neither a label nor an object identity
 *   survives as a key. The id is the `/`-joined label path, so it is unique by
 *   construction and readable in the DOM.
 * - `children` — narrowed to `NavNode[]`, so recursion stays typed.
 */
interface NavNode extends NavItem {
  readonly id: string;
  readonly children?: readonly NavNode[];
}

interface NavSection {
  readonly section: string;
  readonly items: readonly NavNode[];
}

/**
 * Tagus's sidebar (`common/sidebar/sidebar.component.html`) re-implemented
 * data-driven over `NavItem[]` with permission filtering (plan §8.3), instead
 * of the template's ~900 lines of hand-written nav markup. The DOM keeps
 * Tagus's structure — `.sidebar-area`, `.logo`, `.burger-menu`,
 * `.sidebar-menu` > `mat-accordion` with `.sub-title` section headings,
 * expansion panels for parents, `sidebar-menu-link` for leaf routes — so the
 * ported `_sidebar.scss` styles it as-is. Icons are Remix Icon classes; Tagus
 * mixes `flaticon-*` and `ri-*`, and the plan ships Remix Icon only.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
    MatExpansionModule,
    MatTooltipModule,
  ],
  host: {
    // Off-canvas on a phone means off-limits to the tab order and the
    // accessibility tree too; on desktop the rail stays reachable.
    '[attr.inert]': "offCanvas() ? '' : null",
    '(document:keydown.escape)': 'closeDrawer()',
  },
  template: `
    <aside
      class="sidebar-area bg-white box-shadow"
      [class.active]="collapse.collapsed()"
      [class.dark-sidebar]="theme.state().sidebarDark"
      [class.right-sidebar]="theme.state().sidebarRight"
      [class.hide-sidebar]="theme.state().sidebarHidden"
      role="navigation"
      [attr.aria-label]="'nav.primary' | translate"
    >
      <div class="logo bg-white">
        <a routerLink="/dashboard" class="logo-link d-flex align-items-center">
          <span class="logo-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M12 2 2 7l10 5 10-5-10-5Z" />
              <path d="M2 12l10 5 10-5" opacity="0.7" />
              <path d="M2 17l10 5 10-5" opacity="0.4" />
            </svg>
          </span>
          <span class="logo-text">{{ 'nav.brand' | translate }}</span>
        </a>
      </div>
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
      <div class="sidebar-scroll-area">
        <div class="sidebar-inner">
          <div class="sidebar-menu">
            <!--
              Multi-accordion on purpose. A three-level tree collapses its own
              ancestors if one accordion owns every panel: opening
              "Settlements &amp; payouts" would close "Earnings", the branch it
              lives inside. Each level nests its own mat-accordion, and the
              root allows several sections open at once so a vendor can keep
              Catalogue and Finance both to hand.
            -->
            <mat-accordion [displayMode]="'flat'" [multi]="true">
              @for (group of navSections(); track group.section) {
                @if (group.section) {
                  <span class="sub-title gray-color">{{ group.section | translate }}</span>
                }
                @for (item of group.items; track item.id) {
                  <ng-container
                    *ngTemplateOutlet="branch; context: { $implicit: item, depth: 0 }"
                  />
                }
              }
            </mat-accordion>
          </div>

          <!--
            One template, every depth. Depth 0 is a rail entry (icon + label,
            Tagus sidebar-menu-link / top-level panel); deeper nodes are
            sidemenu-item rows inside their parent's sidebar-sub-menu, which
            _sidebar.scss already indents and dots.
          -->
          <ng-template #branch let-item let-depth="depth">
            @if (item.route) {
              @if (depth === 0) {
                <a
                  class="sidebar-menu-link"
                  [routerLink]="item.route"
                  routerLinkActive="active"
                  [routerLinkActiveOptions]="activeMatch"
                  #leafActive="routerLinkActive"
                  [attr.aria-current]="leafActive.isActive ? 'page' : null"
                  [attr.aria-label]="item.label | translate"
                  [matTooltip]="item.label | translate"
                  [matTooltipDisabled]="!collapse.collapsed()"
                  matTooltipPosition="after"
                >
                  <i [class]="item.icon" aria-hidden="true"></i>
                  <span class="title">{{ item.label | translate }}</span>
                </a>
              } @else {
                <li class="sidemenu-item">
                  <a
                    class="sidemenu-link"
                    [routerLink]="item.route"
                    routerLinkActive="active"
                    [routerLinkActiveOptions]="activeMatch"
                    #childActive="routerLinkActive"
                    [attr.aria-current]="childActive.isActive ? 'page' : null"
                    [attr.aria-label]="item.label | translate"
                  >
                    {{ item.label | translate }}
                  </a>
                </li>
              }
            } @else {
              <ng-container
                *ngTemplateOutlet="
                  depth === 0 ? rootGroup : nestedGroup;
                  context: { $implicit: item, depth: depth }
                "
              />
            }
          </ng-template>

          <ng-template #rootGroup let-item let-depth="depth">
            <mat-expansion-panel
              [class.has-active-descendant]="isOnActivePath(item)"
              [expanded]="isOpen(item)"
              (opened)="setOpen(item, true)"
              (closed)="setOpen(item, false)"
            >
              <mat-expansion-panel-header
                [attr.aria-label]="item.label | translate"
                [matTooltip]="item.label | translate"
                [matTooltipDisabled]="!collapse.collapsed()"
                matTooltipPosition="after"
              >
                <mat-panel-title>
                  <i [class]="item.icon" aria-hidden="true"></i>
                  <span class="title">{{ item.label | translate }}</span>
                </mat-panel-title>
              </mat-expansion-panel-header>
              <ul class="sidebar-sub-menu">
                @for (child of item.children; track child.id) {
                  <ng-container
                    *ngTemplateOutlet="branch; context: { $implicit: child, depth: depth + 1 }"
                  />
                }
              </ul>
            </mat-expansion-panel>
          </ng-template>

          <ng-template #nestedGroup let-item let-depth="depth">
            <li class="sidemenu-item sidemenu-item--group">
              <mat-accordion [displayMode]="'flat'" [multi]="true">
                <mat-expansion-panel
                  [class.has-active-descendant]="isOnActivePath(item)"
                  [expanded]="isOpen(item)"
                  (opened)="setOpen(item, true)"
                  (closed)="setOpen(item, false)"
                >
                  <mat-expansion-panel-header [attr.aria-label]="item.label | translate">
                    <mat-panel-title>
                      <span class="title">{{ item.label | translate }}</span>
                    </mat-panel-title>
                  </mat-expansion-panel-header>
                  <ul class="sidebar-sub-menu">
                    @for (child of item.children; track child.id) {
                      <ng-container
                        *ngTemplateOutlet="branch; context: { $implicit: child, depth: depth + 1 }"
                      />
                    }
                  </ul>
                </mat-expansion-panel>
              </mat-accordion>
            </li>
          </ng-template>
        </div>
      </div>
    </aside>
    @if (drawerOpen()) {
      <div class="sidebar-scrim" aria-hidden="true" (click)="collapse.close()"></div>
    }
  `,
  styles: `
    /* ngx-scrollbar replacement: plain scrolling area over the fixed logo. */
    .sidebar-scroll-area {
      height: 100vh;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    /*
     * Tagus's logo is an <img>; our brand is an inline SVG mark, sized to the
     * same 30px slot with Tagus's primary color. Gap replaces physical
     * margin-left/right so LTR and RTL keep the same icon↔wordmark spacing.
     */
    .logo-link {
      gap: 10px;
      min-width: 0;
    }

    .logo-mark {
      display: inline-grid;
      width: 30px;
      height: 30px;
      flex: 0 0 auto;
      place-items: center;
      color: var(--heraBlueColor);
      margin: 0 !important;
    }

    .logo-mark svg {
      width: 26px;
      height: 26px;
      fill: none;
      stroke: currentcolor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /*
     * Keep the wordmark on one line like English "CartJoin Admin". Arabic
     * glyphs are wider at 24px, so slightly tighten size/leading in RTL and
     * align to the writing-mode start edge (right in Arabic).
     */
    .logo-text {
      flex: 1 1 auto;
      min-width: 0;
      margin: 0 !important;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: start;
      line-height: 1.25;
    }

    :host-context([dir='rtl']) .logo-text,
    :host-context(.rtl-enabled) .logo-text {
      font-size: 20px;
      letter-spacing: 0;
    }

    .burger-menu {
      padding: 0;
      background: none;
      border: none;
      cursor: pointer;
    }

    /*
     * ------------------------------------------------------------------
     * Third level
     * ------------------------------------------------------------------
     * _sidebar.scss already styles a panel nested inside a panel body (dot
     * marker, 37px indent, hover fill) because Tagus's own template nests one.
     * What it does not cover is a panel nested inside a .sidemenu-item list
     * row, which is how the recursive template keeps every sub-level in the
     * same <ul> as its leaf siblings. These rules only strip the list
     * chrome so the nested panel sits flush; the look itself stays Tagus's.
     */
    .sidemenu-item--group {
      display: block;
    }

    .sidemenu-item--group .mat-accordion,
    .sidemenu-item--group mat-expansion-panel {
      display: block;
      margin: 0;
      background: transparent;
    }

    /*
     * Tagus tints a parent whose DIRECT child is active via a :has() rule.
     * At three levels the grandparent needs the same cue, and :has() cannot
     * be written generically for "any depth" without re-listing every nesting
     * shape — so the component computes it and sets a class instead.
     */
    /*
     * Both literals are the ones _sidebar.scss already uses for the
     * equivalent direct-child-active state, light and dark. They are repeated
     * rather than tokenised because the file they come from hardcodes them
     * too — introducing a token here alone would leave the two states
     * drifting apart on the next theme change.
     */
    .sidebar-area {
      --app-nav-active-branch: #f5f5f9;
    }

    .sidebar-area.dark-sidebar {
      --app-nav-active-branch: #1e2227;
    }

    :host mat-expansion-panel.has-active-descendant > .mat-expansion-panel-header {
      background-color: var(--app-nav-active-branch);
    }

    /*
     * A collapsed 60px rail is icons only, so its sub-menus are noise; they
     * are hidden until the rail widens on hover or keyboard focus.
     *
     * The media query is load-bearing. Below 1200px, .sidebar-area.active
     * is NOT the collapsed rail — _sidebar.scss re-purposes the same class
     * as the OPEN mobile drawer (left 0, width 260px). Without the query
     * this rule would blank every nested item in the drawer on a phone, where
     * neither :hover nor :focus-within can rescue it.
     */
    @media (min-width: 1200px) {
      .sidebar-area.active:not(:hover):not(:focus-within) .sidebar-sub-menu {
        visibility: hidden;
      }
    }

    /*
     * Mobile drawer backdrop: sits just under the sidebar (z-index 222 in
     * _sidebar.scss) and above the content column. Only rendered while the
     * drawer is open below 1200px, so no desktop rule is needed. The global
     * reduced-motion rule in _motion.scss zeroes the fade.
     */
    @keyframes app-scrim-fade {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }

    .sidebar-scrim {
      position: fixed;
      inset: 0;
      z-index: 221;
      background-color: var(--appScrimColor);
      animation: app-scrim-fade var(--app-motion-duration) var(--app-motion-ease);
    }

    @media (prefers-reduced-motion: reduce) {
      .sidebar-scrim {
        animation: none;
      }
    }
  `,
})
export class SidebarComponent {
  /**
   * How a leaf decides it is the page on screen.
   *
   * This must agree with {@link isRouteActive}, which drives the ancestor
   * expansion and the branch tint. It previously did not: `{ exact: true }`
   * expands to `queryParams: 'exact'` and `paths: 'exact'`, so **Orders**
   * stopped being marked the moment a vendor filtered or paginated the list
   * (`/orders?status=2&page=3`) or opened one (`/orders/123`) — the group
   * stayed tinted while the leaf inside it lost both its `.active` class and
   * its `aria-current="page"`, which is the rail's only programmatic "you are
   * here".
   *
   * `subset` on paths matches on segment boundaries, so `/products` claims
   * `/products/42` but never `/products-archive`; the query string and
   * fragment are state within a page, not a different page.
   */
  protected readonly activeMatch: IsActiveMatchOptions = {
    paths: 'subset',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  };

  readonly items = input<readonly NavItem[]>(NAV_ITEMS);
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  /**
   * The current URL, as a signal. `Router.url` is a plain property, so reading
   * it inside a `computed()` would never invalidate; this is set from every
   * `NavigationEnd` and seeded with wherever the app booted.
   */
  private readonly activeUrl = signal(this.router.url);

  /**
   * Tagus takes the sidebar off-canvas below 1200px (`_sidebar.scss`), where
   * `.sidebar-area.active` becomes the open drawer. Feature-detected because
   * jsdom ships no `matchMedia`.
   */
  private readonly mobileQuery = this.matchMobile();
  private readonly isMobile = signal(this.mobileQuery?.matches ?? false);

  /** The drawer is open on a phone: show the scrim, close on Escape and on navigation. */
  readonly drawerOpen = computed(() => this.isMobile() && this.collapse.collapsed());

  /** The drawer is tucked away on a phone: inert. Always `false` on desktop. */
  readonly offCanvas = computed(() => this.isMobile() && !this.collapse.collapsed());

  readonly visibleItems = computed<readonly NavNode[]>(() =>
    this.items().flatMap((item) => this.filterItem(item, '')),
  );

  /**
   * Every id on the path from a section root down to the link matching the
   * current URL. Drives both the "start expanded" set and the parent
   * highlight, so a vendor deep-linked to `/reports/profit` sees
   * `Reports ▸ Sales` already open with `Profit` marked.
   *
   * Recomputed from `activeUrl`, which the router keeps current — not read off
   * `router.url` at call time, so the template re-evaluates on navigation.
   */
  private readonly activePath = computed<ReadonlySet<string>>(() => {
    const url = this.activeUrl();
    const path = new Set<string>();

    const walk = (nodes: readonly NavNode[], ancestors: readonly string[]): void => {
      for (const node of nodes) {
        if (node.route !== undefined && isRouteActive(url, node.route)) {
          ancestors.forEach((id) => path.add(id));
          path.add(node.id);
        }
        if (node.children?.length) {
          walk(node.children, [...ancestors, node.id]);
        }
      }
    };

    walk(this.visibleItems(), []);
    return path;
  });

  /**
   * Which groups are open.
   *
   * A `linkedSignal`, not a plain one written to from a `NavigationEnd`
   * handler. The set has to follow `activePath()`, and `activePath()` depends
   * on `visibleItems()` — which is empty until the session store hydrates. A
   * one-shot copy taken on navigation therefore lost the race on every cold
   * deep link: the permission filter had not run yet, the path was empty, and
   * nothing re-ran afterwards, so `/reports/profit` opened onto a rail with
   * `Reports ▸ Sales` collapsed — exactly what the expansion exists to avoid.
   *
   * Reactive source, manual override: reading the source re-seeds on
   * navigation and on session hydration alike, while `setOpen()` can still
   * write to it for a group the reader opened by hand.
   */
  private readonly expandedSignal = linkedSignal<ReadonlySet<string>, ReadonlySet<string>>({
    source: this.activePath,
    computation: (path) => new Set(path),
  });

  /** Consecutive permission-filtered items grouped under their Tagus `.sub-title`. */
  readonly navSections = computed<readonly NavSection[]>(() => {
    const sections: NavSection[] = [];

    for (const item of this.visibleItems()) {
      const label = item.section ?? '';
      const current = sections[sections.length - 1];

      if (current && current.section === label) {
        sections[sections.length - 1] = { section: label, items: [...current.items, item] };
      } else {
        sections.push({ section: label, items: [item] });
      }
    }

    // Every group is returned, including an unnamed one. A previous version
    // dropped sectionless groups unless they were the only group, which meant
    // a future `NavItem` without a `section` — the field is optional — would
    // vanish from the rail silently, taking its sectionless neighbours with
    // it. The template renders the heading only when there is one.
    return sections;
  });

  constructor() {
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        // The expansion set follows this through `activePath` — see
        // `expandedSignal`. Nothing is copied imperatively here.
        this.activeUrl.set(event.urlAfterRedirects);
        // A tap on a drawer link should reveal the page it navigated to.
        if (this.mobileQuery?.matches) {
          this.collapse.close();
        }
      }
    });

    if (this.mobileQuery) {
      const query = this.mobileQuery;
      const onChange = (event: MediaQueryListEvent) => this.isMobile.set(event.matches);
      query.addEventListener('change', onChange);
      this.destroyRef.onDestroy(() => query.removeEventListener('change', onChange));
    }
  }

  /** Escape closes the mobile drawer; on desktop the key is left alone. */
  closeDrawer(): void {
    if (this.drawerOpen()) {
      this.collapse.close();
    }
  }

  isOpen(item: NavNode): boolean {
    return this.expandedSignal().has(item.id);
  }

  setOpen(item: NavNode, open: boolean): void {
    this.expandedSignal.update((current) => {
      const next = new Set(current);
      if (open) {
        next.add(item.id);
      } else {
        next.delete(item.id);
      }
      return next;
    });
  }

  /**
   * This group holds the current page somewhere below it. Tagus only tints a
   * parent whose *direct* child is active (a `:has()` rule in `_sidebar.scss`);
   * a three-level tree needs the grandparent tinted too, which is what the
   * `.has-active-descendant` class this feeds is for.
   */
  isOnActivePath(item: NavNode): boolean {
    return this.activePath().has(item.id);
  }

  private matchMobile(): MediaQueryList | null {
    const view = this.document.defaultView;
    return typeof view?.matchMedia === 'function' ? view.matchMedia('(max-width: 1199px)') : null;
  }

  /**
   * Depth-agnostic. A group survives only if something under it does — at any
   * depth — so `Finance ▸ Earnings ▸ Settlements & payouts` disappears whole
   * for a vendor admin who may see neither settlements nor payouts, rather
   * than leaving two empty containers nested in the rail.
   */
  private filterItem(item: NavItem, parentId: string): readonly NavNode[] {
    const role = this.session.vendorAdmin()?.role ?? null;
    const id = parentId === '' ? item.label : `${parentId}/${item.label}`;

    if (item.children?.length) {
      const children = item.children.flatMap((child) => this.filterItem(child, id));
      return children.length ? [{ ...item, id, children }] : [];
    }

    // `children` is spread away rather than carried: reaching here means the
    // item has none worth rendering, and an empty `readonly NavItem[]` would
    // otherwise widen the node back out of `NavNode`.
    const { children: _ignored, ...leaf } = item;
    return this.permissions.hasAny(role, item.permission) ? [{ ...leaf, id }] : [];
  }
}

/**
 * Whether `route` is the page currently on screen.
 *
 * Prefix-matched on a segment boundary, not `startsWith`: `/reports` must not
 * claim `/reports-archive`, and `/products` must still light up on
 * `/products/42`. The query string and fragment are dropped first — a list
 * carrying `?status=5` is still that list.
 */
function isRouteActive(url: string, route: string): boolean {
  const path = url.split(/[?#]/, 1)[0] ?? '';
  return path === route || path.startsWith(`${route}/`);
}

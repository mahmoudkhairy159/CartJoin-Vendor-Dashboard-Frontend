import { CdkTrapFocus } from '@angular/cdk/a11y';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { MAIN_CONTENT_ID } from '@core/a11y/route-focus.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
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
 * Tagus navigation with permission-filtered sections and recursive Material
 * expansion panels. The same tree serves the desktop rail and the drawer.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    CdkTrapFocus,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    MatExpansionModule,
    MatTooltipModule,
  ],
  host: {
    '[attr.inert]': "collapse.drawerViewport() && !collapse.drawerOpen() ? '' : null",
    '(document:keydown.escape)': 'closeDrawer($event)',
  },
  template: `
    <div
      class="sidebar-scrim"
      [class.visible]="collapse.drawerOpen()"
      aria-hidden="true"
      (click)="closeDrawer()"
    ></div>

    <div
      id="app-sidebar-panel"
      class="sidebar-area"
      tabindex="-1"
      [cdkTrapFocus]="collapse.drawerOpen()"
      [class.active]="collapse.collapsed()"
      [attr.role]="collapse.drawerOpen() ? 'dialog' : null"
      [attr.aria-modal]="collapse.drawerOpen() ? 'true' : null"
      [attr.aria-label]="collapse.drawerOpen() ? ('nav.primary' | translate) : null"
    >
      <div class="logo">
        <a routerLink="/dashboard" class="logo-link" [attr.aria-label]="'nav.brand' | translate">
          <i class="logo-mark ri-shopping-cart-2-line" aria-hidden="true"></i>
          <span class="logo-text">{{ 'nav.brand' | translate }}</span>
        </a>
        <button
          type="button"
          #drawerToggle
          class="sidebar-close"
          [hidden]="!collapse.collapsed()"
          [attr.aria-label]="
            (collapse.drawerOpen() ? 'actions.close' : 'nav.toggleSidebar') | translate
          "
          (click)="closeSidebar()"
        >
          <i class="ri-close-line" aria-hidden="true"></i>
        </button>
      </div>

      <nav class="sidebar-menu sidebar-scroll-area" [attr.aria-label]="'nav.primary' | translate">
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
              <h2 class="sub-title">{{ group.section | translate }}</h2>
            }
            @for (item of group.items; track item.id) {
              <ng-container *ngTemplateOutlet="branch; context: { $implicit: item, depth: 0 }" />
            }
          }
        </mat-accordion>

        <!-- Root entries show icons. Nested rows share the same recursive template. -->
        <ng-template #branch let-item let-depth="depth">
          @if (item.route) {
            @if (depth === 0) {
              <a
                class="sidebar-menu-link"
                [routerLink]="item.route"
                [class.active]="isOnActivePath(item)"
                [attr.aria-current]="isOnActivePath(item) ? 'page' : null"
                [attr.aria-label]="item.label | translate"
                [attr.title]="item.label | translate"
                [matTooltip]="item.label | translate"
                [matTooltipDisabled]="!collapse.collapsed() || collapse.drawerOpen()"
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
                  [class.active]="isOnActivePath(item)"
                  [attr.aria-current]="isOnActivePath(item) ? 'page' : null"
                  [attr.aria-label]="item.label | translate"
                  [attr.title]="item.label | translate"
                >
                  <span class="title">{{ item.label | translate }}</span>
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
              [attr.title]="item.label | translate"
              [matTooltip]="item.label | translate"
              [matTooltipDisabled]="!collapse.collapsed() || collapse.drawerOpen()"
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
          <li class="sidemenu-item">
            <mat-accordion [displayMode]="'flat'" [multi]="true">
              <mat-expansion-panel
                [class.has-active-descendant]="isOnActivePath(item)"
                [expanded]="isOpen(item)"
                (opened)="setOpen(item, true)"
                (closed)="setOpen(item, false)"
              >
                <mat-expansion-panel-header
                  [attr.aria-label]="item.label | translate"
                  [attr.title]="item.label | translate"
                >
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
      </nav>
    </div>
  `,
})
export class SidebarComponent {
  readonly items = input<readonly NavItem[]>(NAV_ITEMS);
  readonly collapse = inject(SidebarCollapseService);

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly drawerToggle = viewChild<ElementRef<HTMLButtonElement>>('drawerToggle');

  /**
   * The current URL, as a signal. `Router.url` is a plain property, so reading
   * it inside a `computed()` would never invalidate; this is set from every
   * `NavigationEnd` and seeded with wherever the app booted.
   */
  private readonly activeUrl = signal(this.router.url);

  readonly visibleItems = computed<readonly NavNode[]>(() =>
    this.items().flatMap((item) => this.filterItem(item, '')),
  );

  /** Use the most specific permitted route for the current link and all of its ancestors. */
  private readonly activePath = computed<ReadonlySet<string>>(() => {
    const path = (this.activeUrl().split(/[?#]/, 1)[0] ?? '').replace(/;[^/]*/g, '');
    let longest = 0;
    let active: string[] = [];

    const walk = (nodes: readonly NavNode[], ancestors: readonly string[]): void => {
      for (const node of nodes) {
        if (node.children?.length) {
          walk(node.children, [...ancestors, node.id]);
          continue;
        }

        const route = node.route;
        if (route && route.length > longest && (path === route || path.startsWith(route + '/'))) {
          longest = route.length;
          active = [...ancestors, node.id];
        }
      }
    };

    walk(this.visibleItems(), []);
    return new Set(active);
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
    afterRenderEffect(() => {
      if (this.collapse.drawerOpen()) {
        this.drawerToggle()?.nativeElement.focus({ preventScroll: true });
      }
    });

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        // The expansion set follows this through `activePath` — see
        // `expandedSignal`. Nothing is copied imperatively here.
        this.activeUrl.set(event.urlAfterRedirects);
        if (this.collapse.drawerOpen()) {
          // The route focus service runs while the main content is still inert.
          this.collapse.close();
          this.focusAfterRender(MAIN_CONTENT_ID);
        }
      }
    });
  }

  closeDrawer(event?: Event): void {
    if (!this.collapse.drawerOpen()) return;

    event?.preventDefault();
    this.closeSidebar();
  }

  closeSidebar(): void {
    this.collapse.close();
    this.focusAfterRender('header-sidebar-toggle');
  }

  private focusAfterRender(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus({ preventScroll: true }), {
      injector: this.injector,
    });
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

  isOnActivePath(item: NavNode): boolean {
    return this.activePath().has(item.id);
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

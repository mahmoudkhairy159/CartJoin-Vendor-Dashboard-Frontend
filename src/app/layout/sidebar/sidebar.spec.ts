import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { NavItem } from '@core/models/nav-item.model';
import { SidebarCollapseService } from './sidebar-collapse.service';
import { SidebarComponent } from './sidebar.component';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import {
  signInAsOwner,
  vendorAdminWithPermissions,
  vendorAdminWithUnknownPermissions,
} from '../../../testing/session.stub';

@Component({
  standalone: true,
  template: '',
})
class SidebarRouteStubComponent {}

const DASHBOARD_SHOW = 'dashboard.show' satisfies PermissionKey;
const ORDERS_SHOW = 'orders.show' satisfies PermissionKey;
const SETTINGS_MANAGE = 'my-vendor.update' satisfies PermissionKey;

describe('SidebarComponent', () => {
  const items: readonly NavItem[] = [
    {
      label: 'Dashboard',
      icon: 'ri-dashboard-line',
      route: '/dashboard',
      permission: DASHBOARD_SHOW,
    },
    {
      label: 'My Store',
      icon: 'ri-store-2-line',
      children: [
        {
          label: 'Store settings',
          icon: 'ri-tools-line',
          route: '/settings',
          permission: SETTINGS_MANAGE,
        },
        {
          label: 'Orders',
          icon: 'ri-shopping-bag-line',
          route: '/orders',
          permission: ORDERS_SHOW,
        },
      ],
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([
          { path: 'dashboard', component: SidebarRouteStubComponent },
          { path: 'orders', component: SidebarRouteStubComponent },
          { path: 'orders/:id', component: SidebarRouteStubComponent },
          { path: 'orders-archive', component: SidebarRouteStubComponent },
          { path: 'inventory', component: SidebarRouteStubComponent },
          { path: 'inventory/adjustments', component: SidebarRouteStubComponent },
          { path: 'settings', component: SidebarRouteStubComponent },
        ]),
        {
          provide: TranslateService,
          useValue: {
            translate: (key: string) => () => key,
            instant: (key: string) => key,
            onTranslationRefresh: of(undefined),
          },
        },
      ],
    }).compileComponents();
  });

  function mount(items: readonly NavItem[]): ComponentFixture<SidebarComponent> {
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();
    return fixture;
  }

  function render(items: readonly NavItem[]): string {
    return mount(items).nativeElement.textContent as string;
  }

  it('filters items by role and hides a group whose children are all denied', () => {
    TestBed.inject(SessionStore).setVendorAdmin(vendorAdminWithPermissions([DASHBOARD_SHOW]));

    const text = render(items);

    expect(text).toContain('Dashboard');
    expect(text).not.toContain('My Store');
    expect(text).not.toContain('Store settings');
  });

  it('keeps a group when one child is permitted, and drops only the denied child', () => {
    TestBed.inject(SessionStore).setVendorAdmin(vendorAdminWithPermissions([ORDERS_SHOW]));

    const text = render(items);

    expect(text).toContain('My Store');
    expect(text).toContain('Orders');
    expect(text).not.toContain('Store settings');
  });

  it('shows every item for a role granting all permissions', () => {
    signInAsOwner();

    expect(render(items)).toContain('Store settings');
  });

  it('renders nothing at all without a session', () => {
    const text = render(items);

    expect(text).not.toContain('Dashboard');
    expect(text).not.toContain('My Store');
  });

  it('hides gated links when the permission list is unknown', () => {
    TestBed.inject(SessionStore).setVendorAdmin(vendorAdminWithUnknownPermissions());

    const text = render(items);

    expect(text).not.toContain('Dashboard');
    expect(text).not.toContain('Orders');
  });

  it('renders the real navigation for an owner', () => {
    signInAsOwner();

    expect(render(NAV_ITEMS)).toContain('nav.dashboard');
  });

  /**
   * The rail's information architecture is three levels deep in places
   * (`Finance ▸ Earnings ▸ Settlements & payouts`), which the template renders
   * by recursion. These cover the three ways that used to go wrong.
   */
  describe('nested levels', () => {
    const deep: readonly NavItem[] = [
      {
        label: 'Finance',
        icon: 'ri-line-chart-line',
        section: 'Finance',
        children: [
          {
            label: 'Earnings',
            icon: 'ri-wallet-3-line',
            children: [
              {
                label: 'Orders',
                icon: 'ri-shopping-cart-2-line',
                route: '/orders',
                permission: ORDERS_SHOW,
              },
            ],
          },
        ],
      },
    ];

    it('renders a third level, and drops a branch whose only leaf is denied', () => {
      TestBed.inject(SessionStore).setVendorAdmin(vendorAdminWithPermissions([ORDERS_SHOW]));
      expect(render(deep)).toContain('Earnings');

      TestBed.inject(SessionStore).setVendorAdmin(vendorAdminWithPermissions([DASHBOARD_SHOW]));
      const text = render(deep);
      // The whole branch goes, not just the leaf — an empty container nested
      // two levels down is worse than no entry at all.
      expect(text).not.toContain('Earnings');
      expect(text).not.toContain('Finance');
    });

    /**
     * Regression: the leaves used `{ exact: true }`, which is
     * `queryParams: 'exact'` as well as `paths: 'exact'`. The rail therefore
     * stopped saying where the reader was the moment they filtered a list or
     * opened a record — `aria-current` is the only programmatic "you are here"
     * it exposes.
     */
    it('keeps the leaf marked on a child route and through a query string', async () => {
      signInAsOwner();
      const fixture = mount(deep);

      await TestBed.inject(Router).navigateByUrl('/orders?status=2&page=3');
      fixture.detectChanges();

      const link = (fixture.nativeElement as HTMLElement).querySelector('a.sidemenu-link');
      expect(link?.getAttribute('aria-current')).toBe('page');
      expect(link?.classList.contains('active')).toBe(true);
    });

    /**
     * Regression: expansion was snapshotted imperatively on `NavigationEnd`.
     * On a cold deep link the session had not hydrated yet, so the permission
     * filter returned an empty tree, the active path was empty, and nothing
     * re-ran — the reader landed on a collapsed rail.
     */
    it('expands every ancestor even when the session arrives after navigation', async () => {
      const fixture = mount(deep);
      await TestBed.inject(Router).navigateByUrl('/orders');

      // Session lands only now.
      TestBed.inject(SessionStore).setVendorAdmin(vendorAdminWithPermissions([ORDERS_SHOW]));
      fixture.detectChanges();

      const panels = (fixture.nativeElement as HTMLElement).querySelectorAll(
        'mat-expansion-panel.has-active-descendant',
      );
      // Both the group and the group inside it.
      expect(panels).toHaveLength(2);
    });

    /** `NavItem.section` is optional; a sectionless entry must still render. */
    it('renders an item that declares no section', () => {
      signInAsOwner();

      const text = render([
        {
          label: 'Sectionless',
          icon: 'ri-home-line',
          route: '/dashboard',
          permission: DASHBOARD_SHOW,
        },
        {
          label: 'Grouped',
          icon: 'ri-home-line',
          route: '/orders',
          permission: ORDERS_SHOW,
          section: 'Main',
        },
      ]);

      expect(text).toContain('Sectionless');
      expect(text).toContain('Grouped');
    });
  });

  it('selects only the most specific link for inventory, filters and detail pages', async () => {
    signInAsOwner();
    const fixture = mount(NAV_ITEMS);
    const current = async (url: string): Promise<string[]> => {
      await TestBed.inject(Router).navigateByUrl(url);
      fixture.detectChanges();
      const host: HTMLElement = fixture.nativeElement;
      return Array.from(
        host.querySelectorAll('a.active[aria-current="page"]'),
        (link) => link.getAttribute('href') ?? '',
      );
    };
    expect(await current('/inventory/adjustments?page=2#filters')).toEqual([
      '/inventory/adjustments',
    ]);
    expect(await current('/inventory')).toEqual(['/inventory']);
    expect(await current('/orders/42')).toEqual(['/orders']);
    expect(await current('/orders-archive')).toEqual([]);
  });

  describe('collapsed rail', () => {
    it('names every link and group header for assistive technology', () => {
      signInAsOwner();

      const host: HTMLElement = mount(items).nativeElement;
      const leaf = host.querySelector('a.sidebar-menu-link');
      const header = host.querySelector('mat-expansion-panel-header');

      expect(leaf?.getAttribute('aria-label')).toBe('Dashboard');
      expect(header?.getAttribute('aria-label')).toBe('My Store');
    });
  });

  describe('mobile drawer', () => {
    let listeners: ((event: { matches: boolean }) => void)[];

    function stubMatchMedia(matches: boolean): void {
      listeners = [];
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: (query: string) => ({
          matches: query === '(max-width: 1199.98px)' ? matches : false,
          media: query,
          addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) =>
            listeners.push(listener),
          removeEventListener: () => undefined,
          // The CDK BreakpointObserver behind matTooltip still uses the legacy pair.
          addListener: () => undefined,
          removeListener: () => undefined,
        }),
      });
    }

    afterEach(() => {
      delete (window as { matchMedia?: unknown }).matchMedia;
    });

    it('keeps a collapsed desktop rail separate from an open drawer across resizes', () => {
      stubMatchMedia(false);
      signInAsOwner();
      const fixture = mount(items);
      const collapse = TestBed.inject(SidebarCollapseService);
      const resize = (matches: boolean): void => {
        listeners.forEach((listener) => listener({ matches }));
        fixture.detectChanges();
      };
      collapse.toggle();
      resize(true);
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(true);
      collapse.toggle();
      fixture.detectChanges();
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(false);
      resize(false);
      expect(collapse.collapsed()).toBe(true);
      resize(true);
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(true);
    });

    it('closes after navigating below 1200px', async () => {
      stubMatchMedia(true);
      signInAsOwner();
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();
      mount(items);
      expect(collapse.collapsed()).toBe(true);

      await TestBed.inject(Router).navigateByUrl('/orders');

      expect(collapse.collapsed()).toBe(false);
    });

    it('stays collapsed after navigating on desktop', async () => {
      stubMatchMedia(false);
      signInAsOwner();
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();
      mount(items);

      await TestBed.inject(Router).navigateByUrl('/orders');

      expect(collapse.collapsed()).toBe(true);
    });

    it('is inert while off-canvas and shows a scrim while open', () => {
      stubMatchMedia(true);
      signInAsOwner();
      const collapse = TestBed.inject(SidebarCollapseService);
      const fixture = mount(items);
      const host: HTMLElement = fixture.nativeElement;

      expect(host.hasAttribute('inert')).toBe(true);
      expect(host.querySelector('.sidebar-scrim.visible')).toBeNull();

      collapse.toggle();
      fixture.detectChanges();

      expect(host.hasAttribute('inert')).toBe(false);
      expect(host.querySelector('.sidebar-scrim.visible')).not.toBeNull();
      const dialog = host.querySelector('[role="dialog"][aria-modal="true"]');
      expect(dialog?.getAttribute('aria-label')).toBe('nav.primary');
      expect(dialog?.querySelector('button[aria-label="actions.close"]')).toBe(
        document.activeElement,
      );

      (host.querySelector('.sidebar-scrim.visible') as HTMLElement).click();
      fixture.detectChanges();

      expect(collapse.collapsed()).toBe(false);
    });

    it('closes on Escape', () => {
      stubMatchMedia(true);
      signInAsOwner();
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();
      const fixture = mount(items);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(collapse.collapsed()).toBe(false);
    });

    it('never marks the desktop rail inert', () => {
      stubMatchMedia(false);
      signInAsOwner();
      const host: HTMLElement = mount(items).nativeElement;

      expect(host.hasAttribute('inert')).toBe(false);
    });
  });
});

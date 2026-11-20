import { workspacePage } from '../../../testing/workspace-page.stub';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatMenuTrigger } from '@angular/material/menu';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { Observable, Subject, of, throwError } from 'rxjs';

import { Workspace, WorkspacePage, WorkspaceStore } from '@core/auth/workspace.store';
import { WorkspacesApiService } from '@core/auth/workspaces-api.service';
import { ToastService } from '@core/notifications/toast.service';
import { MyNotification } from '@features/notifications/models/notification.model';
import {
  NotificationTransportStatus,
  PollingNotificationTransport,
} from '@features/notifications/services/notification-transport';
import { signInAsOwner, signInWith } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { HeaderComponent } from './header.component';

describe('HeaderComponent', () => {
  let fixture: ComponentFixture<HeaderComponent>;
  let workspaceList: () => Observable<WorkspacePage>;
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  beforeEach(async () => {
    workspaceList = () => of(workspacePage([]));
    toast.success.mockClear();
    document.documentElement.style.removeProperty('--workspace-menu-width');

    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: WorkspacesApiService, useValue: { list: () => workspaceList() } },
        { provide: ToastService, useValue: toast },
        {
          provide: PollingNotificationTransport,
          useValue: {
            notifications: signal<readonly MyNotification[]>([]),
            unreadCount: signal(0),
            status: signal<NotificationTransportStatus>('idle'),
            paused: signal(false),
            start: vi.fn(),
            stop: vi.fn(),
            refresh: vi.fn(),
            markAsRead: vi.fn(),
            markAllAsRead: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  });

  function render(): void {
    fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  describe('apps launcher', () => {
    it('offers every permitted page, in nav order, with no duplicates', () => {
      signInAsOwner();
      render();

      const shortcuts = fixture.componentInstance.appShortcuts();
      expect(shortcuts.length).toBeGreaterThan(0);
      expect(shortcuts[0]?.route).toBe('/dashboard');
      expect(new Set(shortcuts.map((item) => item.route)).size).toBe(shortcuts.length);
    });

    it('still filters by permission', () => {
      signInWith([]);
      render();

      const shortcuts = fixture.componentInstance.appShortcuts();
      // A CUSTOM role with an empty permission list loses every keyed page;
      // only the deliberately ungated surfaces survive — their nav entries
      // carry no `permission`, and the API serves them to any signed-in
      // vendor (same rationale as nav.config.spec.ts's UNGATED_ROUTES).
      expect(shortcuts.map((item) => item.route).sort()).toEqual([
        '/notifications/inbox',
        '/notifications/preferences',
        '/taxes',
      ]);
    });

    it('groups permitted routes and filters the launcher without removing keyboard menu items', async () => {
      signInAsOwner();
      render();

      // Material renders the menu panel into the overlay only once it opens,
      // so the footer anchor must be queried after opening, from the document.
      const appsTrigger = host().querySelector<HTMLButtonElement>('button.menu-btn');
      expect(appsTrigger).not.toBeNull();
      appsTrigger?.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const links = document.querySelectorAll('.apps-launcher__item');
      expect(links.length).toBe(fixture.componentInstance.appShortcuts().length);
      expect(links[0]?.getAttribute('href')).toBe('/dashboard');
      expect(document.querySelector('.apps-launcher__heading')).not.toBeNull();
      const search = document.querySelector('.apps-launcher__search input') as HTMLInputElement;
      expect(search).not.toBeNull();
      expect(document.activeElement).toBe(search);
      search.value = 'dashboard';
      search.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(document.querySelectorAll('.apps-launcher__item').length).toBe(1);
      expect(document.querySelector('.apps-launcher__item')?.getAttribute('role')).toBe('menuitem');
      expect(host().querySelector('[data-testid="header-date"]')).toBeNull();
    });
  });

  describe('workspace switcher', () => {
    const WORKSPACES: readonly Workspace[] = [
      { tenantId: 1, name: 'Souq One', logoUrl: null },
      { tenantId: 2, name: 'Souq Two', logoUrl: null },
    ];

    async function openSwitcher(): Promise<void> {
      const trigger = fixture.debugElement
        .query(By.css('[data-testid="header-store-name"]'))
        .injector.get(MatMenuTrigger);
      trigger.openMenu();
      fixture.detectChanges();
      // `menuOpened` (which triggers the refresh) fires once the panel has
      // rendered, not inside `openMenu()`.
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }

    function rows(): HTMLButtonElement[] {
      return Array.from(document.querySelectorAll<HTMLButtonElement>('.workspace-menu-item'));
    }

    beforeEach(() => {
      signInAsOwner();
      // The switcher refreshes the list whenever it opens.
      workspaceList = () => of(workspacePage([...WORKSPACES]));
      TestBed.inject(WorkspaceStore).setWorkspaces(WORKSPACES);
      TestBed.inject(WorkspaceStore).selectWorkspace(1);
    });

    it('renders real menu items that announce which workspace is active', async () => {
      render();
      await openSwitcher();

      const options = rows();
      expect(options.length).toBe(2);
      // `mat-menu-item` is what gives MatMenu's roving tabindex / arrow keys
      // something to move between; plain buttons were skipped entirely.
      expect(options.every((row) => row.classList.contains('mat-mdc-menu-item'))).toBe(true);
      expect(options.map((row) => row.getAttribute('role'))).toEqual([
        'menuitemradio',
        'menuitemradio',
      ]);
      expect(options.map((row) => row.getAttribute('aria-checked'))).toEqual(['true', 'false']);
      // The tick stays decorative: `aria-checked` is the announced state.
      expect(
        options[0]!.querySelector('.workspace-menu-item__check')!.getAttribute('aria-hidden'),
      ).toBe('true');
    });

    it('confirms a switch with a toast naming the workspace now in scope', async () => {
      const store = TestBed.inject(WorkspaceStore);
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigateByUrl').mockImplementation(async (url) => {
        expect(store.activeTenantId()).toBe(url === '/' ? 2 : 1);
        return true;
      });
      render();
      await openSwitcher();

      await fixture.componentInstance.selectWorkspace(WORKSPACES[1]!);

      expect(TestBed.inject(WorkspaceStore).activeTenantId()).toBe(2);
      expect(navigate).toHaveBeenNthCalledWith(1, '/auth/select-workspace', {
        skipLocationChange: true,
      });
      expect(navigate).toHaveBeenNthCalledWith(2, '/', { replaceUrl: true });
      expect(toast.success).toHaveBeenCalledWith('nav.workspaceSwitcher.switched');
    });

    it('keeps the original workspace when the current page blocks navigation', async () => {
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(false);
      render();
      await fixture.componentInstance.selectWorkspace(WORKSPACES[1]!);

      expect(TestBed.inject(WorkspaceStore).activeTenantId()).toBe(1);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('blocks picking from a list that is mid-refresh', async () => {
      workspaceList = () => new Subject<WorkspacePage>().asObservable();
      render();
      await openSwitcher();

      expect(rows().every((row) => row.disabled)).toBe(true);
      expect(document.querySelector('.workspace-menu-dropdown ul')!.getAttribute('aria-busy')).toBe(
        'true',
      );
    });

    it('does not re-announce a switch to the workspace already in scope', async () => {
      render();
      await openSwitcher();

      rows()[0]!.click();

      expect(toast.success).not.toHaveBeenCalled();
    });

    it('shows a live-region loading row while the list refreshes on open', async () => {
      workspaceList = () => new Subject<WorkspacePage>().asObservable();
      render();
      await openSwitcher();

      const loading = document.querySelector('[data-testid="workspace-menu-loading"]');
      expect(loading).not.toBeNull();
      expect(loading!.getAttribute('role')).toBe('status');
    });

    it('keeps the known list and offers a retry when the refresh fails', async () => {
      workspaceList = () => throwError(() => ({ statusCode: 500, message: '' }));
      render();
      await openSwitcher();

      const error = document.querySelector('[data-testid="workspace-menu-error"]');
      expect(error).not.toBeNull();
      expect(error!.getAttribute('role')).toBe('alert');
      expect(rows().length).toBe(2);

      workspaceList = () => of(workspacePage([...WORKSPACES]));
      document.querySelector<HTMLButtonElement>('[data-testid="workspace-menu-retry"]')!.click();
      fixture.detectChanges();

      expect(document.querySelector('[data-testid="workspace-menu-error"]')).toBeNull();
    });

    it('leaves the dashboard when the active workspace is no longer approved', async () => {
      workspaceList = () => of(workspacePage([]));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      render();
      await openSwitcher();

      expect(navigate).toHaveBeenCalledWith('/auth/no-workspace', { replaceUrl: true });
      expect(TestBed.inject(WorkspaceStore).activeTenantId()).toBeNull();
      expect(rows()).toHaveLength(0);
    });

    it('cleans up the root CSS variable it writes for the panel width', () => {
      render();
      fixture.componentInstance.onWorkspaceMenuOpened();
      expect(document.documentElement.style.getPropertyValue('--workspace-menu-width')).not.toBe(
        '',
      );

      fixture.destroy();

      expect(document.documentElement.style.getPropertyValue('--workspace-menu-width')).toBe('');
    });
  });

  describe('profile trigger', () => {
    it('is a text button whose visible name leads and a chevron closes it', () => {
      signInAsOwner();
      render();

      const trigger = host().querySelector('[data-testid="profile-trigger"]') as HTMLButtonElement;
      // A styled plain button (the admin-parity restructure), not a Material
      // `mat-button` — the visible copy leads and a chevron closes it.
      expect(trigger.getAttribute('type')).toBe('button');
      // The visible role and name are the accessible name (no aria-label
      // override); `title` carries the full name for truncated rows.
      expect(trigger.getAttribute('title')).toContain('Vendor Admin 1');
      expect(trigger.textContent).toContain('Vendor Admin 1');
      expect(trigger.textContent).toContain('Operator');
      // The admin header's chevron closes the trigger.
      expect(trigger.querySelector('.profile-chevron')).not.toBeNull();
    });
  });
});

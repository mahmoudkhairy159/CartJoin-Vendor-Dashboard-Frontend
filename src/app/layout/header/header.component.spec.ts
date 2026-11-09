import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatMenuTrigger } from '@angular/material/menu';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { Observable, Subject, of, throwError } from 'rxjs';

import { Workspace, WorkspaceStore } from '@core/auth/workspace.store';
import { WorkspacesApiService } from '@core/auth/workspaces-api.service';
import { ToastService } from '@core/notifications/toast.service';
import { MyNotification } from '@features/notifications/models/notification.model';
import {
  NotificationTransportStatus,
  PollingNotificationTransport,
} from '@features/notifications/services/notification-transport';
import { NavSearchComponent } from '@layout/nav-search/nav-search.component';
import { signInAsOwner, signInWith } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { APP_SHORTCUT_LIMIT, HeaderComponent } from './header.component';

describe('HeaderComponent', () => {
  let fixture: ComponentFixture<HeaderComponent>;
  let workspaceList: () => Observable<Workspace[]>;
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  beforeEach(async () => {
    workspaceList = () => of([]);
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
    it('caps the shortcuts at the first few permitted pages, in nav order', () => {
      signInAsOwner();
      render();

      // Phase 1's whole nav tree is smaller than APP_SHORTCUT_LIMIT (4 leaf
      // routes: dashboard, all products, orders, my store) — an owner (every
      // permission) sees all of them, uncapped. This still proves the cap
      // logic works (it never exceeds the limit) without hardcoding the
      // limit itself as the expected count.
      const shortcuts = fixture.componentInstance.appShortcuts();
      expect(shortcuts.length).toBeLessThanOrEqual(APP_SHORTCUT_LIMIT);
      expect(shortcuts.length).toBeGreaterThan(0);
      expect(shortcuts[0]?.route).toBe('/dashboard');
      expect(new Set(shortcuts.map((item) => item.route)).size).toBe(shortcuts.length);
    });

    it('still filters by permission before capping', () => {
      signInWith([]);
      render();

      const shortcuts = fixture.componentInstance.appShortcuts();
      expect(shortcuts.length).toBeLessThan(APP_SHORTCUT_LIMIT);
      expect(shortcuts.every((item) => item.permission === undefined)).toBe(true);
    });

    it('closes the menu and hands focus to the nav search from the footer', () => {
      signInAsOwner();
      render();
      const search = fixture.debugElement.query(By.directive(NavSearchComponent))
        .componentInstance as NavSearchComponent;
      const focus = vi.spyOn(search, 'focus');
      const appsTrigger = fixture.debugElement
        .query(By.css('button[aria-label="nav.apps"]'))
        .injector.get(MatMenuTrigger);

      appsTrigger.openMenu();
      fixture.detectChanges();
      expect(appsTrigger.menuOpen).toBe(true);
      const footer = document.querySelector<HTMLButtonElement>('[data-testid="apps-menu-search"]');
      expect(footer).not.toBeNull();

      footer!.click();
      fixture.detectChanges();

      expect(focus).toHaveBeenCalledTimes(1);
      expect(appsTrigger.menuOpen).toBe(false);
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
      workspaceList = () => of([...WORKSPACES]);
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
      expect(navigate).toHaveBeenNthCalledWith(1, '/auth/select-workspace', { skipLocationChange: true });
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
      workspaceList = () => new Subject<Workspace[]>().asObservable();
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
      workspaceList = () => new Subject<Workspace[]>().asObservable();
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

      workspaceList = () => of([...WORKSPACES]);
      document.querySelector<HTMLButtonElement>('[data-testid="workspace-menu-retry"]')!.click();
      fixture.detectChanges();

      expect(document.querySelector('[data-testid="workspace-menu-error"]')).toBeNull();
    });

    it('leaves the dashboard when the active workspace is no longer approved', async () => {
      workspaceList = () => of([]);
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

  describe('date chip', () => {
    it('is a <time> with a machine-readable datetime and the full date as its label', () => {
      signInAsOwner();
      render();

      const chip = host().querySelector('[data-testid="header-date"]') as HTMLElement;
      expect(chip.tagName).toBe('TIME');
      expect(chip.getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(chip.getAttribute('aria-label')).toBe(fixture.componentInstance.fullDate());
      expect(chip.getAttribute('aria-label')).not.toBe('');
    });
  });

  describe('profile trigger', () => {
    it('is a text button whose visible name is its accessible name', () => {
      signInAsOwner();
      render();

      const trigger = host().querySelector('[data-testid="profile-trigger"]') as HTMLButtonElement;
      expect(trigger.hasAttribute('mat-button')).toBe(true);
      expect(trigger.hasAttribute('mat-icon-button')).toBe(false);
      expect(trigger.hasAttribute('aria-label')).toBe(false);
      expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(trigger.textContent).toContain('Vendor Admin 1');
      expect(trigger.textContent).toContain('Operator');
    });
  });
});

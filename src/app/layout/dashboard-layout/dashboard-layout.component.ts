import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, Router, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, catchError, exhaustMap, filter, fromEvent, merge, timer } from 'rxjs';

import { RouteFocusService } from '@core/a11y/route-focus.service';
import { AuthService } from '@core/auth/auth.service';
import { PermissionInput, PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { FooterComponent } from '@layout/footer/footer.component';
import { HeaderComponent } from '@layout/header/header.component';
import { PageHeaderComponent } from '@layout/page-header/page-header.component';
import { SidebarComponent } from '@layout/sidebar/sidebar.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

const ACCESS_REFRESH_INTERVAL_MS = 30_000;

@Component({
  selector: 'app-dashboard-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    FooterComponent,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <a class="skip-link" href="#app-main-content" [attr.inert]="collapse.drawerOpen() ? '' : null">{{ 'actions.skipToContent' | translate }}</a>
    <div>
      <app-sidebar />
      <div
        class="main-content d-flex flex-column"
        [class.active]="collapse.collapsed()"
        [attr.inert]="collapse.drawerOpen() ? '' : null"
      >
        <app-header />
        <main
          id="app-main-content"
          tabindex="-1"
          class="flex-grow-1"
          [class.is-lang-switching]="i18n.switching()"
          [attr.aria-busy]="i18n.switching() ? 'true' : null"
        >
          <app-page-header />
          <router-outlet />
        </main>
        <app-footer />
      </div>
    </div>
    <div class="cdk-visually-hidden" aria-live="polite" aria-atomic="true">
      {{ routeFocus.announcement() }}
    </div>
  `,
  styles: `
    /* Language switch in flight (I18nService.switching): the content dims and
       stops taking input until the new catalogue and refetched data land.
       The header stays live so the busy language control remains visible. */
    #app-main-content {
      transition: opacity var(--cj-duration-fast) ease;
    }

    #app-main-content.is-lang-switching {
      opacity: 0.5;
      pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
      #app-main-content {
        transition: none;
      }
    }

    /*
     * Ported from Tagus's root app.scss: the shell is a padded content column
     * beside a fixed sidebar; the burger collapse (".active") changes its
     * inline padding only. The sidebar widths (284 / 264 / 324, rail 84) and
     * the 1200px off-canvas switch mirror _sidebar.scss and
     * sidebar-collapse.service.ts — the one sanctioned legacy breakpoint.
     */
    .skip-link {
      position: fixed;
      inset-block-start: -100vh;
      inset-inline-start: var(--cj-space-6);
      z-index: 9999;
      padding: var(--cj-space-3) var(--cj-space-5);
      color: var(--cj-ink);
      background: var(--cj-surface);
      border-radius: var(--appRadiusControl);
      text-decoration: none;
    }

    .skip-link:focus-visible {
      inset-block-start: var(--cj-space-5);
    }

    .main-content {
      --shell-sidebar: 284px;
      --shell-rail: 84px;
      overflow: hidden;
      min-height: 100dvh;
      padding-block-start: 112px;
      padding-inline: var(--shell-sidebar) var(--cj-space-6);

      &.active {
        padding-inline-start: var(--shell-rail);
      }
    }

    @media (min-width: 1200px) and (max-width: 1399.98px) {
      .main-content {
        --shell-sidebar: 264px;
      }
    }

    @media (min-width: 1600px) {
      .main-content {
        --shell-sidebar: 324px;
      }
    }

    /* Tagus takes the sidebar off-canvas below 1200px; content goes full width. */
    @media (max-width: 1199.98px) {
      .main-content,
      .main-content.active {
        padding-inline: var(--cj-space-6);
      }
    }

    @media (max-width: 991.98px) {
      .main-content {
        padding-block-start: 0;
      }
    }

    @media (max-width: 767.98px) {
      .main-content,
      .main-content.active {
        padding-inline: var(--cj-space-4);
      }
    }
  `,
})
export class DashboardLayoutComponent {
  readonly i18n = inject(I18nService);
  readonly collapse = inject(SidebarCollapseService);
  readonly routeFocus = inject(RouteFocusService);
  private readonly auth = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  private readonly permissions = inject(PermissionService);
  private readonly router = inject(Router);

  constructor() {
    this.routeFocus.start();
    merge(
      timer(ACCESS_REFRESH_INTERVAL_MS, ACCESS_REFRESH_INTERVAL_MS),
      fromEvent(this.document, 'visibilitychange'),
    ).pipe(
      filter(() => this.document.visibilityState === 'visible'),
      exhaustMap(() => this.auth.getInfo(true).pipe(catchError(() => EMPTY))),
      takeUntilDestroyed(),
    ).subscribe(({ role }) => {
      for (let route: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
        route;
        route = route.firstChild) {
        if (!this.permissions.hasAny(role, route.data['permission'] as PermissionInput)) {
          void this.router.navigateByUrl('/forbidden', { replaceUrl: true });
          break;
        }
      }
    });
  }
}

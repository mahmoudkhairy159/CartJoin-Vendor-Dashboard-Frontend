import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { RouteFocusService } from '@core/a11y/route-focus.service';
import { ThemeService } from '@core/preferences/theme.service';
import { CustomizerStateService } from '@layout/customizer/customizer-state.service';
import { CustomizerComponent } from '@layout/customizer/customizer.component';
import { FooterComponent } from '@layout/footer/footer.component';
import { HeaderComponent } from '@layout/header/header.component';
import { PageHeaderComponent } from '@layout/page-header/page-header.component';
import { SidebarComponent } from '@layout/sidebar/sidebar.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

@Component({
  selector: 'app-dashboard-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  providers: [CustomizerStateService],
  imports: [
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    FooterComponent,
    PageHeaderComponent,
    CustomizerComponent,
    TranslatePipe,
  ],
  template: `
    <a class="skip-link" href="#app-main-content">{{ 'actions.skipToContent' | translate }}</a>
    <div
      [class.card-borderd-theme]="theme.state().cardBorder"
      [class.card-border-radius]="!theme.state().cardRounded"
    >
      <app-sidebar />
      <div
        class="main-content d-flex flex-column"
        [class.active]="collapse.collapsed()"
        [class.right-sidebar]="theme.state().sidebarRight"
        [class.hide-sidebar]="theme.state().sidebarHidden"
      >
        <app-header />
        <main id="app-main-content" tabindex="-1" class="flex-grow-1">
          <app-page-header />
          <router-outlet />
        </main>
        <app-footer />
      </div>
      <app-customizer />
    </div>
    <div class="cdk-visually-hidden" aria-live="polite" aria-atomic="true">
      {{ routeFocus.announcement() }}
    </div>
  `,
  styles: `
    /*
     * Ported from Tagus's root app.scss: the shell is a padded content column
     * beside a fixed sidebar; the burger collapse (".active"), right-sidebar and
     * hide-sidebar states change its inline padding only. Logical properties
     * collapse Tagus's mirrored ".rtl-enabled" copy into these single rules.
     */
    .skip-link {
      position: fixed;
      inset-block-start: -100vh;
      inset-inline-start: 24px;
      z-index: 9999;
      padding: 10px 20px;
      color: var(--blackColor);
      background: var(--cj-surface);
      border-radius: var(--appRadiusControl);
      text-decoration: none;
    }

    .skip-link:focus-visible {
      inset-block-start: 20px;
    }

    .main-content {
      overflow: hidden;
      min-height: 100vh;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);
      padding: {
        block-start: 112px;
        inline-start: 284px;
        inline-end: 24px;
      }

      &.active {
        padding-inline-start: 84px;
      }

      &.right-sidebar {
        padding: {
          inline-start: 24px;
          inline-end: 284px;
        }

        &.active {
          padding-inline-end: 84px;
        }
      }

      &.hide-sidebar {
        padding-inline-start: 84px;

        &.right-sidebar {
          padding: {
            inline-start: 24px;
            inline-end: 84px;
          }
        }
      }
    }

    /* Tagus takes the sidebar off-canvas below 1200px; content goes full width. */
    @media only screen and (max-width: 1199px) {
      .main-content {
        padding: {
          block-start: 112px;
          inline: 24px;
        }

        &.active,
        &.hide-sidebar {
          padding-inline: 24px;
        }

        &.right-sidebar {
          padding-inline: 24px;

          &.active {
            padding-inline: 24px;
          }
        }
      }
    }

    @media only screen and (max-width: 991px) {
      .main-content {
        padding-block-start: 0;
      }
    }

    @media only screen and (max-width: 767px) {
      .main-content {
        padding-inline: 16px;

        &.active,
        &.hide-sidebar {
          padding-inline: 16px;
        }

        &.right-sidebar {
          padding-inline: 16px;

          &.active {
            padding-inline: 16px;
          }
        }
      }
    }

    @media only screen and (min-width: 1200px) and (max-width: 1399px) {
      .main-content {
        padding-inline-start: 264px;

        &.active {
          padding-inline-start: 84px;
        }

        &.right-sidebar {
          padding: {
            inline-start: 24px;
            inline-end: 264px;
          }

          &.active {
            padding-inline-end: 84px;
          }
        }

        &.hide-sidebar {
          padding-inline-start: 84px;

          &.right-sidebar {
            padding: {
              inline-start: 24px;
              inline-end: 84px;
            }
          }
        }
      }
    }

    @media only screen and (min-width: 1600px) {
      .main-content {
        padding: {
          inline-start: 324px;
          inline-end: 24px;
        }

        &.active {
          padding-inline-start: 84px;
        }

        &.right-sidebar {
          padding: {
            inline-start: 24px;
            inline-end: 324px;
          }

          &.active {
            padding-inline-end: 84px;
          }
        }

        &.hide-sidebar {
          padding-inline-start: 84px;

          &.right-sidebar {
            padding: {
              inline-start: 24px;
              inline-end: 84px;
            }
          }
        }
      }
    }
  `,
})
export class DashboardLayoutComponent {
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);
  readonly routeFocus = inject(RouteFocusService);

  constructor() {
    this.routeFocus.start();
  }
}

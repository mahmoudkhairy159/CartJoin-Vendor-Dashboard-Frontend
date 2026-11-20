import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { I18nService } from '@core/i18n/i18n.service';
import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';

/**
 * Dedicated host for the Tagus `blank-page` surfaces (plan §8.2): no sidebar,
 * header or footer — the shell is hidden by routing rather than by
 * Tagus's `router.url` check. The auth screens themselves render Tagus's
 * centered `.tagus-form` card (`h-100vh pt-50 pb-50` + `d-table` pattern).
 */
@Component({
  selector: 'app-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterOutlet, LanguageSwitcherComponent],
  template: `
    <main class="auth-layout">
      <div class="auth-layout__content">
        <div
          class="auth-layout__page"
          [class.is-lang-switching]="i18n.switching()"
          [attr.aria-busy]="i18n.switching() ? 'true' : null"
        >
          <router-outlet />
        </div>

        <footer class="auth-layout__footer">
          <app-language-switcher />
        </footer>
      </div>
    </main>
  `,
  styles: `
    /* Language switch in flight: the form dims, the switcher below stays live. */
    .auth-layout__page {
      transition: opacity var(--cj-duration-fast) ease;
    }

    .auth-layout__page.is-lang-switching {
      opacity: 0.5;
      pointer-events: none;
    }

    @media (prefers-reduced-motion: reduce) {
      .auth-layout__page {
        transition: none;
      }
    }

    /* Flex centring rather than Tagus's d-table cell: the card must stay
       centred yet scroll normally once a tall form (validation messages, the
       password policy list) exceeds the viewport.

       --appHeroGradient (defined in _tokens.scss for exactly this kind of
       full-bleed backdrop, unused until now) replaces the flat #f5f5f5 page
       background so the auth card reads as a considered flagship screen
       rather than a bare form. It's a subtle radial/linear teal wash that
       resolves to an opaque page colour by its final stop in both themes
       (white / #14171c), so it never sits, semi-transparent, under text --
       only ever under the card, which keeps its own opaque surface. */
    .auth-layout {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      min-height: 100dvh;
      padding: 40px 20px;
      background: var(--appHeroGradient);
    }

    .auth-layout__content {
      width: min(100%, 460px);
    }

    /* Outside the card: a page-level preference, not part of signing in. */
    .auth-layout__footer {
      display: flex;
      justify-content: center;
      margin-block-start: 22px;
    }
  `,
})
export class AuthLayoutComponent {
  readonly i18n = inject(I18nService);
}

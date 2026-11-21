import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';

import { I18nService } from '@core/i18n/i18n.service';

/**
 * The shared chrome for every authentication screen, ported from Tagus's
 * `authentication/login` template: the centered `.tagus-form` column whose
 * `.title` block carries the heading and a muted subtitle, followed by the
 * projected form.
 *
 * Tagus decorates the title with `img/logo-icon.png` and social-login demo
 * buttons; both are licensed demo media and are deliberately not ported.
 * Centering is owned by the auth layout.
 */
@Component({
  selector: 'app-auth-card',
  standalone: true,
  imports: [AppImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tagus-form" [class.auth-card--sign-in-size]="reserveSignInSpace()">
      <div class="auth-card__brand">
        <img appImage [appImagePriority]="true" [appImagePlaceholder]="true" class="auth-card__mark" src="cartjoin-mark.svg" width="44" height="44" alt="" />
        <span class="auth-card__wordmark">{{ brand() }}</span>
      </div>

      <div class="title">
        <!-- Focus lands here on mount: every auth screen is a fresh route, so
             moving focus to the new heading announces the step change instead
             of leaving screen-reader attention on the previous screen's
             submit button. An h1 (not h2): the auth layout has no other
             heading, and axe page-has-heading-one flagged these screens. -->
        <h1 class="mb-0" tabindex="-1" #heading>{{ title() }}</h1>
        @if (subtitle()) {
          <p class="muted-color">{{ subtitle() }}</p>
        }
      </div>

      <ng-content />
    </div>
  `,
  styles: `
    /* One elevated surface for the whole form. Tagus's demo leaves the heading
       and submit button on the bare page with only the inputs on white, which
       reads as an unfinished fragment on a wide viewport; the card tokens
       (radius/shadow/dark surface) are the template's own.

       Now that .auth-layout paints --appHeroGradient behind it (see
       auth-layout.component.ts), the card needs a touch more definition to
       read as sitting on that backdrop rather than blending into it: a
       hairline border from the existing token set plus a slightly larger
       radius derived from --appRadiusCard (10px) rather than a new literal,
       proportioned for a hero-sized card instead of a table/list card. */
    .tagus-form {
      padding: 35px;
      background-color: var(--cj-surface);
      border: 1px solid var(--appSubtleBorderColor);
      border-radius: calc(var(--appRadiusCard) * 1.5);
      box-shadow: var(--appCardShadow);
    }

    /* Keep the card and language switcher stable when sign-out returns to sign-in. */
    .auth-card--sign-in-size {
      min-block-size: 35rem;
    }

    .auth-card__brand {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-block-end: 28px;
    }

    .auth-card__mark {
      flex-shrink: 0;
    }

    .auth-card__wordmark {
      color: var(--blackColor);
      font-family: var(--headingFontFamily);
      font-size: var(--cj-text-lg);
      font-weight: 500;
      letter-spacing: 0.01em;
    }

    /* Ported from Tagus login.component.scss (.tagus-form .title). */
    .title {
      margin-bottom: 28px;

      h1 {
        font-size: var(--cj-text-2xl);
      }

      p {
        margin-block: 8px 0;
        font-size: var(--cj-text-md);
        line-height: 1.6;
      }
    }

    :host-context(body.dark-theme) {
      .tagus-form {
        background-color: var(--appSurfaceColor);
      }

      .auth-card__wordmark {
        color: var(--whiteColor);
      }
    }

    @media (max-width: 767px) {
      .auth-card--sign-in-size {
        min-block-size: 32rem;
      }

      .tagus-form {
        padding: 25px 20px;
      }

      .auth-card__brand {
        margin-block-end: 22px;
      }

      .title {
        margin-bottom: 20px;

        h1 {
          font-size: var(--cj-text-xl);
        }

        p {
          font-size: var(--cj-text-md);
        }
      }
    }
  `,
})
export class AuthCardComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly reserveSignInSpace = input(false);
  private readonly i18n = inject(I18nService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  readonly brand = computed(() => {
    this.i18n.catalogueVersion();
    return this.i18n.instant('app.title');
  });

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
  }
}

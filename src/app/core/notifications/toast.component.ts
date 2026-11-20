import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MAT_SNACK_BAR_DATA, MatSnackBarRef } from '@angular/material/snack-bar';
import { TranslatePipe } from '@ngx-translate/core';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastData {
  readonly kind: ToastKind;
  readonly message: string;
}

const TOAST_ICONS: Readonly<Record<ToastKind, string>> = {
  success: 'ri-check-line',
  error: 'ri-error-warning-line',
  info: 'ri-information-line',
};

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [TranslatePipe],
  // The LiveAnnouncer in ToastService speaks the message (assertive for
  // errors), so the card itself carries no live-region role.
  template: `
    <div class="app-toast-card {{ kindClass() }}">
      <span class="app-toast-card__icon" aria-hidden="true">
        <i [class]="iconClass()"></i>
      </span>
      <span class="app-toast-card__message">{{ data.message }}</span>
      @if (data.kind === 'error') {
        <button
          type="button"
          class="app-toast-card__dismiss"
          [attr.aria-label]="'actions.dismiss' | translate"
          (click)="dismiss()"
        >
          <i class="ri-close-line" aria-hidden="true"></i>
        </button>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .app-toast-card {
        --toast-accent: var(--cj-info);

        position: relative;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        gap: var(--appSpace3);
        align-items: center;
        min-width: min(360px, calc(100vw - 32px));
        max-width: min(520px, calc(100vw - 32px));
        padding: var(--appSpace3) var(--appSpace4);
        color: var(--appTextColor);
        background: var(--cj-elevated);
        border: var(--appHairlineWidth) solid var(--appBorderColor);
        border-radius: var(--cj-radius-md);
        box-shadow: var(--cj-elevation-2), var(--cj-inset-highlight);
      }

      .app-toast-card__dismiss {
        display: inline-grid;
        place-items: center;
        inline-size: var(--cj-size-touch);
        block-size: var(--cj-size-touch);
        margin-block: calc(var(--cj-space-2) * -1);
        margin-inline-end: calc(var(--cj-space-2) * -1);
        padding: 0;
        border: 0;
        border-radius: var(--cj-radius-sm);
        background: transparent;
        color: var(--cj-muted);
        font-size: var(--cj-text-lg);
        cursor: pointer;
        transition: background-color var(--cj-duration-fast) var(--cj-ease-out);
      }

      .app-toast-card__dismiss:hover {
        background: var(--cj-sunken);
        color: var(--cj-ink);
      }

      .app-toast-card--success {
        --toast-accent: var(--appPositiveColor);
      }

      .app-toast-card--error {
        --toast-accent: var(--appNegativeColor);
      }

      .app-toast-card--info {
        --toast-accent: var(--cj-info);
      }

      .app-toast-card__icon {
        display: inline-grid;
        place-items: center;
        inline-size: var(--appIconSmall);
        block-size: var(--appIconSmall);
        color: var(--toast-accent);
        background: transparent;
        border-radius: var(--appRadiusControl);
        font-size: var(--appIconSmall);
        line-height: 1;
      }

      .app-toast-card__message {
        min-width: 0;
        color: var(--appTextColor);
        font-size: var(--appTextBody);
        font-weight: 400;
        line-height: 1.45;
        overflow-wrap: anywhere;
      }

      @media (prefers-reduced-motion: reduce) {
        .app-toast-card {
          animation: none;
          transition: none;
        }
      }

      @media (max-width: 479.98px) {
        .app-toast-card {
          min-width: calc(100vw - 24px);
          padding: var(--appSpace3) var(--appSpace4);
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent {
  protected readonly data = inject<ToastData>(MAT_SNACK_BAR_DATA);
  private readonly ref = inject(MatSnackBarRef);

  protected dismiss(): void {
    this.ref.dismiss();
  }

  protected readonly iconClass = computed(() => TOAST_ICONS[this.data.kind]);
  protected readonly kindClass = computed(() => `app-toast-card--${this.data.kind}`);
}

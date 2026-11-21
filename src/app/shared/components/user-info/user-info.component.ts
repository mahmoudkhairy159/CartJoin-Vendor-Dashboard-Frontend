import { EntityReference } from '@shared/utils/entity-destinations';
import { AppImageComponent, type ImageSource } from '@cartjoin/dashboard-core/image';
import { NgTemplateOutlet } from '@angular/common';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { personInitials } from '@shared/utils/person-initials';

/** `circle` for people and workspaces, `rounded` for products/brands/variants. */
export type MediaCellShape = 'circle' | 'rounded';

/**
 * The app's single media cell (Tagus products-customers `.user-info`): a
 * fixed-size media slot beside a name/subtitle block. Project extra chips into
 * the name row. Styles live in `styles/_tables.scss` (`.app-media-cell`).
 *
 * RTL contract — the slot is first in the DOM so it always sits at the
 * inline-start (right in Arabic, left in English), and it is ALWAYS rendered
 * (image, fallback icon or initials) so every row's name starts at the same
 * edge. Names are `<bdi>` *inside* block spans: the spans inherit the page
 * direction (so `text-align: start` agrees across rows) while the `<bdi>`
 * isolates a Latin name in Arabic, never the whole row. Never wrap this cell
 * in `dir="auto"` — a Latin name would flip the media to the other side.
 */
@Component({
  selector: 'app-user-info',
  standalone: true,
  imports: [AppImageComponent, EntityLinkComponent, ImagePreviewComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
      max-width: 100%;
    }
  `,
  template: `
    <div class="user-info app-media-cell" [class.app-media-cell--rounded]="shape() === 'rounded'">
      <span class="app-media-cell__media" [attr.aria-hidden]="preview() && resolvedImageUrl() ? null : 'true'">
        @if (resolvedImageUrl(); as url) {
          <ng-template #thumbnail>
            <img appImage [src]="url" [appImageSources]="imageSources()" appImageSizes="40px" alt="" (error)="onImageError(url)" />
          </ng-template>
          @if (preview()) {
            <button [appImagePreview]="url" [imagePreviewLabel]="name()">
              <ng-container [ngTemplateOutlet]="thumbnail" />
            </button>
          } @else {
            <ng-container [ngTemplateOutlet]="thumbnail" />
          }
        } @else if (fallbackIcon(); as icon) {
          <i [class]="icon"></i>
        } @else {
          <span class="user-info__initials">{{ initials() }}</span>
        }
      </span>
      <span class="app-media-cell__text title">
        <span class="app-media-cell__name">
          @if (reference(); as target) {
            <app-entity-link [type]="target.type" [id]="target.id" [name]="name()" />
          } @else {
            <bdi>{{ name() }}</bdi>
          }
          <ng-content />
        </span>
        @if (subtitle()) {
          <span class="app-media-cell__subtitle"><bdi>{{ subtitle() }}</bdi></span>
        }
      </span>
    </div>
  `,
})
export class UserInfoComponent {
  readonly name = input.required<string>();
  readonly preview = input(false);
  readonly reference = input<EntityReference>();
  readonly subtitle = input<string | null | undefined>('');
  readonly imageSources = input<readonly ImageSource[] | null>();
  readonly imageUrl = input<string | null | undefined>(null);
  readonly shape = input<MediaCellShape>('circle');
  /** Remix icon class shown instead of initials when there is no usable image. */
  readonly fallbackIcon = input<string | null>(null);

  readonly initials = computed(() => personInitials(this.name()));

  /** The URL that failed to load; a new `imageUrl` value retries automatically. */
  private readonly brokenUrl = signal<string | null>(null);

  readonly resolvedImageUrl = computed(() => {
    const url = this.imageUrl();
    return url && url !== this.brokenUrl() ? url : null;
  });

  onImageError(url: string): void {
    this.brokenUrl.set(url);
  }
}

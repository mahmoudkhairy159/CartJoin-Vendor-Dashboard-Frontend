import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { AppImageComponent, type ImageSource } from '@cartjoin/dashboard-core/image';
import { TranslatePipe } from '@ngx-translate/core';

import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

@Component({
  selector: 'app-image-thumbnail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppImageComponent, ImagePreviewComponent, NgTemplateOutlet, TranslatePipe],
  host: {
    class: 'app-media-cell__media',
    '[class.app-media-cell__media--rounded]': 'rounded()',
    '[class.app-media-cell__media--preview]': 'preview()',
    '[attr.aria-hidden]': 'preview() ? null : "true"',
  },
  template: `
    @if (resolvedImageUrl(); as url) {
      <ng-template #thumbnail>
        <img
          appImage
          [src]="url"
          [appImageSources]="imageSources()"
          [appImageSizes]="preview() ? '44px' : '40px'"
          alt=""
          (appImageFailed)="brokenUrl.set(url)"
        />
      </ng-template>
      @if (preview()) {
        <button
          [appImagePreview]="url"
          [imagePreviewLabel]="label()"
          [imagePreviewHover]="true"
          [imagePreviewSources]="imageSources()"
        >
          <ng-container [ngTemplateOutlet]="thumbnail" />
        </button>
      } @else {
        <ng-container [ngTemplateOutlet]="thumbnail" />
      }
    } @else {
      <span>
        @if (preview()) {
          <span class="cdk-visually-hidden">{{ 'imagePreview.noImage' | translate }}</span>
        }
        @if (fallbackText(); as text) {
          {{ text }}
        } @else {
          <i [class]="fallbackIcon()" aria-hidden="true"></i>
        }
      </span>
    }
  `,
})
export class ImageThumbnailComponent {
  readonly label = input<string | null>();
  readonly imageUrl = input<string | null | undefined>(null);
  readonly imageSources = input<readonly ImageSource[] | null>();
  readonly preview = input(true);
  readonly rounded = input(true);
  readonly fallbackIcon = input('ri-image-line');
  readonly fallbackText = input<string>();

  protected readonly brokenUrl = signal<string | null>(null);
  protected readonly resolvedImageUrl = computed(() => {
    const url = this.imageUrl()?.trim();
    return url && url !== this.brokenUrl() ? url : null;
  });
}

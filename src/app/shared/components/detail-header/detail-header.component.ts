import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent, type ImageSource } from '@cartjoin/dashboard-core/image';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import type { MediaCellShape } from '@shared/components/user-info/user-info.component';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Tagus profile/products-customers identity composition scaled for a detail
 * hero. Chips and actions remain feature-owned projected content.
 */
@Component({
  selector: 'app-detail-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ImagePreviewComponent, AppImageComponent, MatCardModule, EntityLinkComponent, TranslatePipe],
  template: `
    <mat-card class="mb-25 tagus-card app-detail-header">
      <mat-card-content>
        <div class="app-detail-header__identity">
          <div class="app-detail-header__person">
            <!-- Media first in the DOM = inline-start in LTR and RTL. -->
            @if (resolvedImageUrl() || initials() || icon()) {
              <span
                class="app-detail-header__avatar"
                [class.app-detail-header__avatar--rounded]="imageShape() === 'rounded' && !!resolvedImageUrl()"
                [class.app-detail-header__avatar--icon]="!resolvedImageUrl() && !initials() && !!icon()"
              >
                @if (resolvedImageUrl(); as url) {
                  <button [appImagePreview]="url" [imagePreviewLabel]="title()">
                    <img appImage [appImagePriority]="true" [src]="url"
                      [appImageSources]="imageSources()" appImageSizes="64px"
                      alt="" (appImageFailed)="onImageError(url)" />
                  </button>
                } @else if (initials(); as fallbackInitials) {
                  <span aria-hidden="true">{{ fallbackInitials }}</span>
                } @else if (icon(); as fallbackIcon) {
                  <i [class]="fallbackIcon" aria-hidden="true"></i>
                }
              </span>
            }

            <div class="app-detail-header__headline">
              <h4 class="fw-medium mb-0"><bdi dir="auto">{{ title() }}</bdi></h4>
              @if (subtitle(); as supportingText) {
                <p class="muted-color app-detail-header__subtitle mb-0"
                  [class.app-detail-header__subtitle--compact]="subtitleTitle()"
                  [attr.title]="subtitleTitle()">
                  @if (subtitleReference(); as reference) {
                    <app-entity-link [type]="reference.type" [id]="reference.id"
                      ><bdi dir="auto" [class.app-order-reference]="monoSubtitle()">{{ supportingText }}</bdi></app-entity-link
                    >
                  } @else {
                    <bdi dir="auto">{{ supportingText }}</bdi>
                  }
                </p>
              }
              <div class="app-detail-header__chips">
                @if (recordId(); as id) {
                  <span class="app-detail-header__meta-chip">
                    {{ 'table.columns.id' | translate }} <bdi dir="ltr">#{{ id }}</bdi>
                  </span>
                }
                <ng-content select="[detailHeaderChips]" />
              </div>
            </div>
          </div>

          <div class="app-detail-header__actions">
            <ng-content select="[detailHeaderActions]" />
          </div>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .app-detail-header__subtitle--compact {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `,
})
export class DetailHeaderComponent {
  readonly title = input.required<string>();
  readonly recordId = input<number | null>(null);
  readonly subtitleReference = input<EntityReference | null>(null);
  readonly subtitle = input<string | null>(null);
  readonly subtitleTitle = input<string | null>(null);
  readonly monoSubtitle = input(false);
  readonly imageUrl = input<string | null>(null);
  readonly imageSources = input<readonly ImageSource[] | undefined>();
  readonly initials = input<string | null>(null);
  readonly icon = input<string | null>(null);
  /** `circle` for people (default), `rounded` for products, stores and brands. */
  readonly imageShape = input<MediaCellShape>('circle');

  /** The URL that failed to load: the header falls back to initials or icon. */
  private readonly brokenUrl = signal<string | null>(null);

  readonly resolvedImageUrl = computed(() => {
    const url = this.imageUrl();
    return url && url !== this.brokenUrl() ? url : null;
  });

  onImageError(url: string): void {
    this.brokenUrl.set(url);
  }
}

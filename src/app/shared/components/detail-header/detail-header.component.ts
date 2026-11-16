import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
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
  imports: [MatCardModule, EntityLinkComponent, TranslatePipe],
  template: `
    <mat-card class="mb-25 tagus-card app-detail-header">
      <mat-card-content>
        <div class="app-detail-header__identity">
          <div class="app-detail-header__person">
            @if (imageUrl() || initials() || icon()) {
              <span
                class="app-detail-header__avatar"
                [class.app-detail-header__avatar--icon]="!imageUrl() && !initials() && !!icon()"
              >
                @if (imageUrl(); as url) {
                  <img [src]="url" alt="" />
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
  readonly initials = input<string | null>(null);
  readonly icon = input<string | null>(null);
}

import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

/**
 * Tagus `mat-card.tagus-card` with the recent-orders / products-customers
 * header (h5 title + optional total + action row). Feature screens project
 * filters/buttons into `[entityCardActions]` and the table/form into default
 * content.
 */
@Component({
  selector: 'app-entity-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule],
  template: `
    <mat-card class="mb-25 tagus-card">
      <mat-card-header>
        <!-- h2 on the h5 scale via the h5 utility class: the page h1 must
             not skip to h5 (axe heading-order), and the class keeps Tagus's
             exact card-title look. -->
        <h2 class="h5 mb-0">
          {{ title() }}
          @if (count() !== null) {
            <span class="gray-color fw-medium">({{ count() }})</span>
          }
        </h2>
        <div class="d-flex align-items-center tagus-card-header-actions">
          <ng-content select="[entityCardActions]" />
        </div>
      </mat-card-header>
      <mat-card-content>
        <ng-content />
      </mat-card-content>
    </mat-card>
  `,
})
export class EntityCardComponent {
  readonly title = input.required<string>();
  readonly count = input<number | null>(null);
}

import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';

export interface InfoCardRow {
  label: string;
  value: string | number;
  reference?: boolean;
}

/**
 * Titled Tagus personal-info card. Plain rows are data-driven; links, chips,
 * dates and direction-isolated values remain semantic projected rows.
 */
@Component({
  selector: 'app-info-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntityCardComponent],
  template: `
    <app-entity-card [title]="title()">
      <dl class="tagus-dl app-info-card__rows">
        @for (row of rows(); track $index) {
          <div>
            <dt>{{ row.label }}</dt>
            <dd>
              @if (row.reference) {
                <bdi dir="ltr" class="app-info-card__reference" [attr.title]="row.value">{{ row.value }}</bdi>
              } @else {
                {{ row.value }}
              }
            </dd>
          </div>
        }
        <ng-content select="[infoCardRow]" />
      </dl>
      <ng-content />
    </app-entity-card>
  `,
})
export class InfoCardComponent {
  readonly title = input.required<string>();
  readonly rows = input<readonly InfoCardRow[]>([]);
}

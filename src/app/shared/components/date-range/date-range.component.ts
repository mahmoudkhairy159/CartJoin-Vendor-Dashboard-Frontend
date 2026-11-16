import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
} from '@angular/core';

import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { formatBackendUtcDateRange } from '@shared/utils/date-range';

@Component({
  selector: 'app-date-range',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<bdi dir="auto" [attr.title]="title()">{{ label() }}</bdi>`,
  styles: `
    :host {
      display: inline-block;
      max-inline-size: 100%;
      min-inline-size: 0;
      vertical-align: bottom;
    }
    bdi {
      display: block;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      overflow-wrap: normal;
      word-break: normal;
    }
  `,
})
export class DateRangeComponent {
  private readonly locale = inject(LOCALE_ID);
  readonly start = input<string | null | undefined>();
  readonly end = input<string | null | undefined>();
  readonly emptyStart = input('—');
  readonly emptyEnd = input('—');

  readonly label = computed(() =>
    formatBackendUtcDateRange(
      this.start(),
      this.end(),
      this.locale,
      this.emptyStart(),
      this.emptyEnd(),
    ),
  );
  readonly title = computed(
    () =>
      `${formatBackendUtcDateTime(this.start(), this.locale, 'long', this.emptyStart())} – ${formatBackendUtcDateTime(this.end(), this.locale, 'long', this.emptyEnd())}`,
  );
}

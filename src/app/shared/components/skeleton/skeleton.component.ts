import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SkeletonComponent as SharedSkeletonComponent, type SkeletonKind } from '@cartjoin/dashboard-core/skeleton';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe, SharedSkeletonComponent],
  template: `
    <cj-skeleton [kind]="kind() ?? (shape() === 'circle' ? 'avatar' : 'text')"
      [repeat]="repeat()" [columns]="columns()" [label]="'loading.skeleton' | translate" />
  `,
})
export class SkeletonComponent {
  readonly repeat = input(3);
  readonly shape = input<'line' | 'circle'>('line');
  readonly kind = input<SkeletonKind>();
  readonly columns = input(4);
}

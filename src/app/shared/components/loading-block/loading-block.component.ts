import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SkeletonComponent, type SkeletonKind } from '@cartjoin/dashboard-core/skeleton';

@Component({
  selector: 'app-loading-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent],
  template: `
    <div class="app-loading-block">
      <cj-skeleton [kind]="kind()" [repeat]="repeat() ?? defaultRepeat()" [columns]="columns()" [label]="label()" />
    </div>
  `,
})
export class LoadingBlockComponent {
  readonly label = input.required<string>();
  readonly repeat = input<number>();
  readonly kind = input<SkeletonKind>('text');
  readonly columns = input(4);

  protected defaultRepeat(): number {
    switch (this.kind()) {
      case 'chart': return 1;
      case 'form': return 2;
      default: return 5;
    }
  }
}

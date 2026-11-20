import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';

/**
 * Marks a horizontal scroll container with which inline edges still hide
 * content; `styles/_tables.scss` fades those edges (`app-scroll-cue--start` /
 * `--end`). Direction-agnostic: RTL reports a negative `scrollLeft`, so the
 * distance from the inline-start edge is its absolute value in both.
 *
 * While the content overflows, the container also joins the tab order, so a
 * keyboard user can scroll it with the arrow keys (axe `scrollable-region-focusable`).
 */
@Directive({
  selector: '[appScrollCue]',
  standalone: true,
  host: {
    class: 'app-scroll-cue',
    '(scroll)': 'update()',
    '[class.app-scroll-cue--start]': 'hiddenStart()',
    '[class.app-scroll-cue--end]': 'hiddenEnd()',
    '[attr.tabindex]': 'tabStop()',
  },
})
export class ScrollCueDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  protected readonly overflowing = signal(false);
  protected readonly hiddenStart = signal(false);
  protected readonly hiddenEnd = signal(false);
  /** A tabindex the template already set wins; otherwise only while it scrolls. */
  private readonly authoredTabIndex = this.host.getAttribute('tabindex');
  protected readonly tabStop = computed(
    () => this.authoredTabIndex ?? (this.overflowing() ? '0' : null),
  );

  constructor() {
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        this.update();
        return;
      }
      const observer = new ResizeObserver(() => this.update());
      observer.observe(this.host);
      const content = this.host.firstElementChild;
      if (content) {
        observer.observe(content);
      }
      this.destroyRef.onDestroy(() => observer.disconnect());
      this.update();
    });
  }

  update(): void {
    const max = this.host.scrollWidth - this.host.clientWidth;
    const fromStart = Math.abs(this.host.scrollLeft);
    const overflowing = max > 1;
    this.overflowing.set(overflowing);
    this.hiddenStart.set(overflowing && fromStart > 1);
    this.hiddenEnd.set(overflowing && fromStart < max - 1);
  }
}

import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MediaCellShape, UserInfoComponent } from './user-info.component';

@Component({
  standalone: true,
  imports: [UserInfoComponent],
  template: `
    <app-user-info
      [name]="name()"
      [subtitle]="subtitle()"
      [imageUrl]="imageUrl()"
      [shape]="shape()"
      [fallbackIcon]="fallbackIcon()"
    />
  `,
})
class UserInfoHostComponent {
  readonly name = signal('Sara Ahmed');
  readonly subtitle = signal<string | null>('sara@example.com');
  readonly imageUrl = signal<string | null>(null);
  readonly shape = signal<MediaCellShape>('circle');
  readonly fallbackIcon = signal<string | null>(null);
}

describe('UserInfoComponent (shared media cell)', () => {
  let fixture: ComponentFixture<UserInfoHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [UserInfoHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(UserInfoHostComponent);
    fixture.detectChanges();
  });

  function query(selector: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  it('puts the media slot first in the DOM so it sits at the inline-start', () => {
    const cell = query('.app-media-cell')!;
    expect(cell.firstElementChild?.classList).toContain('app-media-cell__media');
    expect(cell.lastElementChild?.classList).toContain('app-media-cell__text');
  });

  it('never lets dir="auto" wrap the row, only isolates the text', () => {
    fixture.componentInstance.name.set('محمد Ali');
    fixture.detectChanges();

    expect(query('[dir]')).toBeNull();
    expect(query('.app-media-cell__name bdi')?.textContent?.trim()).toBe('محمد Ali');
    expect(query('.app-media-cell__subtitle bdi')?.textContent?.trim()).toBe('sara@example.com');
  });

  it('always renders the media slot: initials for people without an image', () => {
    expect(query('.app-media-cell__media')?.textContent?.trim()).toBe('SA');
    expect(query('.app-media-cell__media img')).toBeNull();
  });

  it('renders a lazy, decorative image and falls back on a load error', () => {
    fixture.componentInstance.imageUrl.set('https://cdn.example/a.png');
    fixture.detectChanges();

    const img = query('.app-media-cell__media img') as HTMLImageElement;
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');

    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(query('.app-media-cell__media img')).toBeNull();
    expect(query('.app-media-cell__media')?.textContent?.trim()).toBe('SA');

    // A new URL retries.
    fixture.componentInstance.imageUrl.set('https://cdn.example/b.png');
    fixture.detectChanges();
    expect(query('.app-media-cell__media img')).not.toBeNull();
  });

  it('uses a rounded square and a neutral icon for products', () => {
    fixture.componentInstance.shape.set('rounded');
    fixture.componentInstance.fallbackIcon.set('ri-image-line');
    fixture.detectChanges();

    expect(query('.app-media-cell--rounded')).not.toBeNull();
    expect(query('.app-media-cell__media i.ri-image-line')).not.toBeNull();
  });

  it('omits the subtitle line when there is none', () => {
    fixture.componentInstance.subtitle.set(null);
    fixture.detectChanges();
    expect(query('.app-media-cell__subtitle')).toBeNull();
  });
});

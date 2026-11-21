import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { DetailHeaderComponent } from './detail-header.component';

@Component({
  standalone: true,
  imports: [DetailHeaderComponent],
  template: `
    <app-detail-header
      title="Support Agent"
      subtitle="support@example.com"
      [initials]="initials()"
      [imageUrl]="imageUrl()"
      [imageShape]="imageShape()"
      icon="ri-user-star-line"
    >
      <span detailHeaderChips data-testid="header-chip">Active</span>
      <button detailHeaderActions data-testid="header-action" type="button">Edit</button>
    </app-detail-header>
  `,
})
class DetailHeaderHostComponent {
  readonly initials = signal<string | null>('SA');
  readonly imageUrl = signal<string | null>(null);
  readonly imageShape = signal<'circle' | 'rounded'>('circle');
}

describe('DetailHeaderComponent', () => {
  let fixture: ComponentFixture<DetailHeaderHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DetailHeaderHostComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();
    fixture = TestBed.createComponent(DetailHeaderHostComponent);
    fixture.detectChanges();
  });

  it('renders title, subtitle, initials and both projected slots', () => {
    expect(text()).toContain('Support Agent');
    expect(text()).toContain('support@example.com');
    expect(query('.app-detail-header__avatar')?.textContent?.trim()).toBe('SA');
    expect(query('[data-testid="header-chip"]')).not.toBeNull();
    expect(query('[data-testid="header-action"]')).not.toBeNull();
  });

  it('uses an icon tile when neither an image nor initials are supplied', () => {
    fixture.componentInstance.initials.set(null);
    fixture.detectChanges();

    expect(query('.app-detail-header__avatar--icon .ri-user-star-line')).not.toBeNull();
  });

  it('renders the media before the headline and rounds product imagery', () => {
    fixture.componentInstance.imageUrl.set('https://cdn.example/p.png');
    fixture.componentInstance.imageShape.set('rounded');
    fixture.detectChanges();

    const person = query('.app-detail-header__person')!;
    expect(person.firstElementChild?.classList).toContain('app-detail-header__avatar');
    expect(query('.app-detail-header__avatar--rounded img')?.getAttribute('alt')).toBe('');
  });

  it('falls back to initials when the image fails to load', () => {
    fixture.componentInstance.imageUrl.set('https://cdn.example/broken.png');
    fixture.detectChanges();

    query('.app-detail-header__avatar img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(query('.app-detail-header__avatar img')).toBeNull();
    expect(query('.app-detail-header__avatar')?.textContent?.trim()).toBe('SA');
  });

  it('keeps the rounded image slot when the icon replaces a failed photo', () => {
    fixture.componentInstance.initials.set(null);
    fixture.componentInstance.imageUrl.set('https://cdn.example/broken.png');
    fixture.componentInstance.imageShape.set('rounded');
    fixture.detectChanges();

    const roundedAvatar = query('.app-detail-header__avatar--rounded');
    query('.app-detail-header__avatar img')?.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(query('.app-detail-header__avatar--rounded')).toBe(roundedAvatar);
    expect(roundedAvatar?.querySelector('.ri-user-star-line')).not.toBeNull();
    expect(query('.app-detail-header__avatar--icon')).toBeNull();
  });

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

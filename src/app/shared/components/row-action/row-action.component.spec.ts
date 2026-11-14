import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { RowActionComponent } from './row-action.component';

describe('RowActionComponent', () => {
  const build = async (
    inputs: Partial<{
      link: string | undefined;
      label: string;
      icon: string;
      testId: string | null;
      ariaLabel: string | null;
      disabled: boolean;
    }> = {},
  ): Promise<ComponentFixture<RowActionComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [RowActionComponent],
        providers: [provideRouter([]), provideNoopAnimations(), provideTranslateStub()],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(RowActionComponent);
    fixture.componentRef.setInput('label', inputs.label ?? 'View');
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value as unknown as never);
    }
    fixture.detectChanges();
    return fixture;
  };

  afterEach(() => TestBed.resetTestingModule());

  it('renders a router link with the icon and label', async () => {
    const fixture = await build({ link: '/products/501', label: 'View', testId: 'view-product-501' });
    const anchor: HTMLAnchorElement = fixture.nativeElement.querySelector('a.row-action');

    expect(anchor).not.toBeNull();
    expect(anchor.getAttribute('href')).toBe('/products/501');
    expect(anchor.getAttribute('data-testid')).toBe('view-product-501');
    expect(anchor.querySelector('i')?.className).toContain('ri-eye-line');
    expect(anchor.textContent?.trim()).toBe('View');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('renders a button with the clicked output when no link is bound', async () => {
    const fixture = await build({ label: 'Mark as read', disabled: true });
    const emitted: void[] = [];
    fixture.componentInstance.clicked.subscribe(() => emitted.push(undefined));
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.row-action');
    expect(button).not.toBeNull();
    expect(button.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('a')).toBeNull();

    button.click();
    fixture.detectChanges();
    expect(emitted.length).toBe(0); // disabled swallows the click
  });

  it('carries the aria label when provided', async () => {
    const fixture = await build({ link: '/orders/7', label: 'View', ariaLabel: 'View order ORD-7' });
    const anchor = fixture.nativeElement.querySelector('a.row-action');

    expect(anchor?.getAttribute('aria-label')).toBe('View order ORD-7');
    expect(anchor?.textContent?.trim()).toBe('View');
  });

  it('defaults the icon to the eye glyph', async () => {
    const fixture = await build({ link: '/brands/1' });
    expect(fixture.nativeElement.querySelector('.row-action i')?.className).toBe('ri-eye-line');
  });
});

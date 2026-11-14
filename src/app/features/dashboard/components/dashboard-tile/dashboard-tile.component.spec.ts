import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { DashboardTileComponent } from './dashboard-tile.component';

describe('DashboardTileComponent', () => {
  const build = async (
    inputs: Partial<{ status: 'loading'; flushContent: boolean }> = {},
  ): Promise<ComponentFixture<DashboardTileComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [DashboardTileComponent],
        providers: [provideTranslateStub()],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(DashboardTileComponent);
    fixture.componentRef.setInput('widgetKey', 'sales');
    fixture.componentRef.setInput('status', inputs.status ?? 'ready');
    fixture.componentRef.setInput('flushContent', inputs.flushContent ?? false);
    fixture.detectChanges();
    return fixture;
  };

  afterEach(() => TestBed.resetTestingModule());

  // The KPI row zeroes the tile's content padding through this input — the
  // page used to reach in with a deprecated `::ng-deep` instead.
  it('marks the card for content flushing when flushContent is set', async () => {
    const fixture = await build({ flushContent: true });
    const card: HTMLElement | null = fixture.nativeElement.querySelector('.dashboard-tile');

    expect(card?.classList.contains('dashboard-tile--flush-content')).toBe(true);
  });

  it('does not flush content padding by default', async () => {
    const fixture = await build();
    const card: HTMLElement | null = fixture.nativeElement.querySelector('.dashboard-tile');

    expect(card?.classList.contains('dashboard-tile--flush-content')).toBe(false);
  });

  it('renders the skeleton while loading', async () => {
    const fixture = await build({ status: 'loading' });

    expect(fixture.nativeElement.querySelector('app-skeleton')).not.toBeNull();
  });
});

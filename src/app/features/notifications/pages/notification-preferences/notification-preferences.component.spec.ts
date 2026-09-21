import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Subject, of } from 'rxjs';

import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { NotificationPreferencesComponent } from './notification-preferences.component';

describe('NotificationPreferencesComponent', () => {
  const api = { topics: vi.fn(), subscriptions: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn() };

  const topics = {
    items: [
      { key: 'orders', name: 'Orders', channels: ['in_app'] },
      { key: 'payouts', name: 'Payouts', channels: ['in_app'] },
    ],
  };

  const build = async (): Promise<ComponentFixture<NotificationPreferencesComponent>> => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [NotificationPreferencesComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: NotificationsApiService, useValue: api },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(NotificationPreferencesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.topics.mockReset().mockReturnValue(of(topics));
    api.subscriptions.mockReset().mockReturnValue(of({ items: [] }));
    api.subscribe.mockReset();
    api.unsubscribe.mockReset();
  });

  // A single `busyTopic` disabled EVERY row while one of them saved.
  it('disables only the row whose request is in flight', async () => {
    const inFlight = new Subject<unknown>();
    api.subscribe.mockReturnValue(inFlight);

    const fixture = await build();
    const component = fixture.componentInstance;

    component.subscribe(topics.items[0] as never);
    fixture.detectChanges();

    expect(component.isBusy('orders')).toBe(true);
    expect(component.isBusy('payouts')).toBe(false);

    const host: HTMLElement = fixture.nativeElement;
    const busyRow = host.querySelector<HTMLButtonElement>('button[data-testid="subscribe-orders"]');
    const otherRow = host.querySelector<HTMLButtonElement>('button[data-testid="subscribe-payouts"]');

    expect(busyRow).not.toBeNull();
    expect(otherRow).not.toBeNull();
    expect(busyRow?.disabled).toBe(true);
    expect(otherRow?.disabled).toBe(false);

    inFlight.complete();
  });

  it('does not swallow a click on a different topic while one is saving', async () => {
    api.subscribe.mockReturnValue(new Subject());

    const fixture = await build();
    const component = fixture.componentInstance;

    component.subscribe(topics.items[0] as never);
    component.subscribe(topics.items[1] as never);

    expect(api.subscribe).toHaveBeenCalledTimes(2);
    // A repeat click on the SAME row is still ignored.
    component.subscribe(topics.items[0] as never);
    expect(api.subscribe).toHaveBeenCalledTimes(2);
  });
});

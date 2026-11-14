import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { MyNotification } from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { PollingNotificationTransport } from '../../services/notification-transport';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { NotificationInboxComponent } from './notification-inbox.component';

describe('NotificationInboxComponent', () => {
  const api = { listMine: vi.fn(), markMineAsRead: vi.fn(), markAllMineAsRead: vi.fn() };
  const transport = { refresh: vi.fn() };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const page = (items: MyNotification[]): Paginated<MyNotification> => ({
    items,
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  });

  const notification = (message: string): MyNotification =>
    ({
      id: 3,
      title: 'Order shipped',
      message,
      channel: 'in_app',
      status: 'sent',
      is_read: false,
      created_at: '2026-01-01T00:00:00Z',
    }) as unknown as MyNotification;

  const build = async (
    params: Record<string, string> = {},
  ): Promise<ComponentFixture<NotificationInboxComponent>> => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap(params));

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [NotificationInboxComponent],
        providers: [
          provideRouter([{ path: 'notifications', children: [] }]),
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: NotificationsApiService, useValue: api },
          { provide: PollingNotificationTransport, useValue: transport },
          { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        ],
      })
      .compileComponents();

    signInAsOwner();
    const fixture = TestBed.createComponent(NotificationInboxComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api.listMine.mockReset();
    api.markMineAsRead.mockReset();
    api.markAllMineAsRead.mockReset();
    transport.refresh.mockReset();
  });

  // Filtering to "unread" and finding none is not "your inbox is empty".
  it('shows the filtered-empty state when a filter returns nothing', async () => {
    api.listMine.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="notifications-filtered-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="notifications-empty"]')).toBeNull();
    expect(host.textContent).toContain('notifications.list.filteredEmpty.title');
    expect(host.textContent).not.toContain('notifications.inbox.empty.title');
  });

  it('shows the true-empty state when nothing is filtering the inbox', async () => {
    api.listMine.mockReturnValue(of(page([])));

    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('[data-testid="notifications-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="notifications-filtered-empty"]')).toBeNull();
  });

  it('clears the filters from the URL when the filtered-empty action is used', async () => {
    api.listMine.mockReturnValue(of(page([])));

    const fixture = await build({ search: 'xyz' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.clearFilters();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ search: null }) }),
    );
  });

  // The body used to be printed raw into the cell, so one long message turned
  // the row into a wall of text.
  it('renders the message body in a clamped cell carrying the full text', async () => {
    const long = 'x'.repeat(400);
    api.listMine.mockReturnValue(of(page([notification(long)])));

    const fixture = await build();
    const cell: HTMLElement | null = fixture.nativeElement.querySelector('.inbox__message');

    expect(cell).not.toBeNull();
    expect(cell?.getAttribute('title')).toBe(long);
    expect(fixture.nativeElement.querySelector('[data-testid="notification-open-3"]')).not.toBeNull();
  });

  // An all-read (or empty) page makes "mark all as read" a no-op — the
  // button used to stay enabled and look actionable.
  it('disables mark-all-as-read when the page has no unread rows', async () => {
    const read = { ...notification('done'), is_read: true };
    api.listMine.mockReturnValue(of(page([read])));

    const fixture = await build();
    const button: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      'button[data-testid="mark-all-as-read"]',
    );

    expect(button).not.toBeNull();
    expect(button?.disabled).toBe(true);
  });

  it('enables mark-all-as-read while at least one row is unread', async () => {
    api.listMine.mockReturnValue(
      of(page([{ ...notification('new'), is_read: false }, { ...notification('old'), is_read: true }])),
    );

    const fixture = await build();
    const button: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      'button[data-testid="mark-all-as-read"]',
    );

    expect(button?.disabled).toBe(false);
  });
});

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TranslatePipe } from '@ngx-translate/core';
import { forkJoin } from 'rxjs';

import { apiErrorMessage } from '@core/api/api-error-message';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { PageStatus } from '@shared/utils/page-status';
import {
  NotificationChannel,
  NotificationSubscription,
  NotificationTopic,
} from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { describeChannels, notificationChannelLabels } from '../notification-views';

/**
 * Which topics this vendor admin is subscribed to, and on which channels.
 *
 * **Not gated**, like the rest of the module: these are the operator's own
 * preferences, and no `vendorPermission:` middleware stands in front of any
 * of the four routes involved.
 *
 * The two reads are combined because neither is enough alone: `topics` lists
 * what *can* be subscribed to (`{items: [...]}`, not a page) and
 * `subscriptions` lists what *is*, keyed by `topic_key` — so a topic's
 * current channels only exist by joining them.
 *
 * **Subscribing is idempotent.** `subscribe` answers a success carrying
 * `was_already_subscribed`, and `unsubscribe` carries `was_subscribed`, so a
 * repeated click is not an error — it is how the channels on an existing
 * subscription are changed.
 *
 * Channels are optional in the payload: omitting them accepts the topic's
 * defaults, which is why "all channels" is left unsent rather than
 * enumerated. There is no dedicated "update channels" endpoint — changing
 * channels re-subscribes with the full new list, it never diffs/patches.
 *
 * Payload shapes verified against `BaseUserNotificationController` (the vendor
 * `NotificationController` only overrides `guard()`):
 * - `TopicSubscriptionRequest` — `topic_key => ['required','string','max:191']`,
 *   `channels => ['nullable','array','min:1']`, `channels.* => Rule::in(driver
 *   keys)`. `min:1` is why an emptied channel set is refused here rather than
 *   sent: `[]` would read as "defaults", not as "none".
 * - `TopicUnsubscriptionRequest` — `topic_key` only, same rules.
 * Both trim `topic_key` in `prepareForValidation()`; the keys come straight
 * from `GET /notifications/topics`, so there is nothing to trim on this side.
 */
@Component({
  selector: 'app-notification-preferences',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './notification-preferences.component.html',
  styleUrl: './notification-preferences.component.scss',
})
export class NotificationPreferencesComponent {
  private readonly api = inject(NotificationsApiService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  /**
   * Used for its failure taxonomy only — `fail()` resolves offline / 403 /
   * tenant-scope 404 / 429 / 5xx the same way every form in the app does.
   * `begin()` is deliberately NOT used: its `busy` is a single flag, and one
   * global flag is exactly the regression `busyTopics` below exists to
   * prevent. There is no `FormGroup` here either — the toggles write straight
   * through — so there is no control for `fieldError` to read.
   */
  private readonly saveSubmit = createAsyncFormSubmit();

  readonly channels = ['database'] as const;
  readonly saveError = this.saveSubmit.formError;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly topics = signal<readonly NotificationTopic[]>([]);
  readonly subscriptions = signal<readonly NotificationSubscription[]>([]);
  /**
   * The topic keys with a request in flight — a SET, not one key: a single
   * `busyTopic` disabled every row on the screen while one of them saved, so
   * a slow request froze the whole page. Each row is now gated on its own key.
   */
  readonly busyTopics = signal<ReadonlySet<string>>(new Set());

  readonly channelLabels = translatedComputed(() => notificationChannelLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('notifications.emptyValue'));

  /** `topic_key` → the subscription, which is how the two reads are joined. */
  private readonly byKey = computed(
    () => new Map(this.subscriptions().map((row) => [row.topic_key, row])),
  );

  readonly rows = computed(() =>
    this.topics().map((topic) => {
      const subscription = this.byKey().get(topic.key);

      return {
        topic,
        subscribed: subscription !== undefined,
        // A subscription's channels, or the topic's own defaults when it has
        // none of its own — the payload omits channels in that case.
        channels: (subscription?.channels ?? topic.channels ?? ['database']).filter((channel) => channel === 'database'),
      };
    }),
  );

  constructor() {
    this.reload();
  }

  reload(): void {
    this.status.set('loading');

    // Neither read is enough alone, so both or neither.
    forkJoin({ topics: this.api.topics(), subscriptions: this.api.subscriptions() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ topics, subscriptions }) => {
          this.topics.set(topics?.items ?? []);
          this.subscriptions.set(subscriptions?.items ?? []);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(apiErrorMessage(error));
          this.status.set('error');
        },
      });
  }

  channelLabel(channel: NotificationChannel): string {
    return this.channelLabels()[channel] ?? channel;
  }

  /**
   * A topic key is backend-supplied (`order.created`) — anything that is not
   * alphanumeric is folded to `-` so the id stays usable as an
   * `aria-labelledby` / `aria-describedby` token.
   */
  topicHeadingId(topicKey: string): string {
    return `notification-topic-${this.slug(topicKey)}`;
  }

  channelsLedeId(topicKey: string): string {
    return `notification-channels-${this.slug(topicKey)}-lede`;
  }

  /** "Email — Orders": the channel alone repeats once per topic on the page. */
  channelToggleLabel(topic: NotificationTopic, channel: NotificationChannel): string {
    return `${this.channelLabel(channel)} — ${topic.name || topic.key}`;
  }

  describe(channels: readonly string[]): string {
    return describeChannels(channels, this.channelLabels(), this.dash());
  }

  isChannelOn(topicKey: string, channel: NotificationChannel): boolean {
    const row = this.rows().find((candidate) => candidate.topic.key === topicKey);
    return row?.channels.some((selected) => selected === channel) ?? false;
  }

  subscribe(topic: NotificationTopic): void {
    // No channels: the backend applies the topic's defaults.
    this.send(topic.key, () => this.api.subscribe({ topic_key: topic.key }), 'subscribed');
  }

  unsubscribe(topic: NotificationTopic): void {
    this.send(topic.key, () => this.api.unsubscribe({ topic_key: topic.key }), 'unsubscribed');
  }

  /**
   * Changing channels is a re-subscribe: there is no dedicated update route,
   * and `subscribe` is idempotent by design — it answers
   * `was_already_subscribed: true` rather than failing.
   */
  toggleChannel(topicKey: string, channel: NotificationChannel, checked: boolean): void {
    const row = this.rows().find((candidate) => candidate.topic.key === topicKey);
    if (!row) {
      return;
    }

    const next = checked
      ? [...new Set([...row.channels, channel])]
      : row.channels.filter((value) => value !== channel);

    if (next.length === 0) {
      // `channels => ['nullable','array','min:1']`: an empty array would read
      // as "defaults", not as "none" — so the honest way to receive nothing is
      // to unsubscribe. Routed through the same alert as every other failure.
      this.saveSubmit.setFormError('notifications.preferences.errors.noChannels');
      return;
    }

    this.send(
      topicKey,
      () =>
        this.api.subscribe({
          topic_key: topicKey,
          channels: next as readonly NotificationChannel[],
        }),
      'channelsSaved',
    );
  }

  /** Whether THIS topic has a request in flight (never "any topic does"). */
  isBusy(topicKey: string): boolean {
    return this.busyTopics().has(topicKey);
  }

  private setBusy(topicKey: string, busy: boolean): void {
    this.busyTopics.update((current) => {
      const next = new Set(current);
      if (busy) {
        next.add(topicKey);
      } else {
        next.delete(topicKey);
      }
      return next;
    });
  }

  private send(
    topicKey: string,
    request: () => ReturnType<NotificationsApiService['subscribe']>,
    successKey: 'subscribed' | 'unsubscribed' | 'channelsSaved',
  ): void {
    // Only a repeat click on the SAME row is ignored; a different topic is a
    // different request and must not be swallowed.
    if (this.isBusy(topicKey)) {
      return;
    }

    this.setBusy(topicKey, true);
    this.saveSubmit.setFormError(null);
    request()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.setBusy(topicKey, false);
          this.toast.success(`notifications.preferences.${successKey}`);
          // The result echoes the service's own view, but only a re-read
          // shows both sides consistently, so the two lists are refetched.
          this.reload();
        },
        error: (error: ApiError) => {
          this.setBusy(topicKey, false);
          this.saveSubmit.fail(error, { defaultMessage: 'errors.generic' });
        },
      });
  }

  private slug(topicKey: string): string {
    return topicKey.replace(/[^a-zA-Z0-9]+/g, '-');
  }
}

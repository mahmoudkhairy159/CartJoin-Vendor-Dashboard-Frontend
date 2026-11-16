import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { ENTITY_DESTINATIONS, EntityType, entityCommands } from '@shared/utils/entity-destinations';

/** Tagus table/detail text link, preserving content when the target is unavailable. */
@Component({
  selector: 'app-entity-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet, EntityLabelComponent],
  styles: `
    :host { min-inline-size: 0; }
    a.main-color {
      color: var(--appHeadingColor) !important;
      font-family: var(--fontFamily);
      font-weight: 400;
      text-decoration: none;
    }
    a.main-color:hover, a.main-color:focus-visible { text-decoration: underline; }
  `,
  template: `
    <ng-template #content><ng-content /></ng-template>
    <!-- The name+ID pattern: when a name is bound, the projected label is
         the shared app-entity-label treatment (readable name + muted #id,
         muted-#id-only fallback). Bind "?? null" so a missing name still
         renders the fallback rather than falling through to ng-content. -->
    <ng-template #labelOrContent>
      @if (name() !== undefined) {
        <app-entity-label [name]="name()" [id]="id()" />
      } @else {
        <ng-container [ngTemplateOutlet]="content" />
      }
    </ng-template>
    @if (commands(); as target) {
      <a class="main-color" [routerLink]="target" (click)="$event.stopPropagation()"
        ><ng-container [ngTemplateOutlet]="labelOrContent"
      /></a>
    } @else {
      <ng-container [ngTemplateOutlet]="labelOrContent" />
    }
  `,
})
export class EntityLinkComponent {
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly type = input.required<EntityType>();
  readonly id = input<number | null | undefined>(null);
  /**
   * Readable display name for the shared name+ID treatment. `undefined`
   * (unbound) keeps the projected content — the behavior every existing
   * caller relies on; `null` (bound but unknown) renders the muted `#id`
   * fallback — callers pass `?? null`.
   */
  readonly name = input<string | null | undefined>(undefined);
  readonly commands = computed(() =>
    this.permissions.has(
      this.session.vendorAdmin()?.role,
      ENTITY_DESTINATIONS[this.type()].permission,
    )
      ? entityCommands(this.type(), this.id())
      : null,
  );
}

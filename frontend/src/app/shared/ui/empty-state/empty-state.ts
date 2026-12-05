import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Friendly empty state: an illustrated icon, a title, a hint and an optional
 * call to action.
 *
 *   <sv-empty icon="shopping_cart" title="Aún no hay pedidos"
 *             hint="Crea el primero para empezar." actionLabel="Nuevo pedido"
 *             (action)="openCreateDialog()" />
 */
@Component({
  selector: 'sv-empty',
  imports: [MatIconModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-empty', '[class.sv-empty--compact]': 'compact()' },
  template: `
    <div class="sv-empty__art" aria-hidden="true">
      <span class="sv-empty__ring"></span>
      <span class="sv-empty__ring sv-empty__ring--2"></span>
      <span class="sv-empty__icon"><mat-icon>{{ icon() }}</mat-icon></span>
    </div>
    <div class="sv-empty__title">{{ title() }}</div>
    @if (hint()) {
      <div class="sv-empty__hint">{{ hint() }}</div>
    }
    @if (actionLabel()) {
      <button mat-flat-button class="new-button sv-empty__action" (click)="action.emit()">
        <mat-icon>{{ actionIcon() }}</mat-icon>
        {{ actionLabel() }}
      </button>
    }
  `,
})
export class EmptyState {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly hint = input<string>();
  readonly actionLabel = input<string>();
  readonly actionIcon = input('add');
  readonly compact = input(false, { transform: booleanAttribute });
  readonly action = output<void>();
}

import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl';

const GROUPS = [
  {
    title: 'En cualquier pantalla',
    icon: 'public',
    keys: [
      { keys: [MOD, 'K'], label: 'Buscar o ir a cualquier parte' },
      { keys: ['N'], label: 'Crear nuevo (pedido, producto, cliente…) en la lista actual' },
      { keys: ['/'], label: 'Ir al buscador de la página' },
      { keys: ['Alt', 'T'], label: 'Cambiar modo claro / oscuro' },
      { keys: ['?'], label: 'Ver esta ayuda' },
    ],
  },
  {
    title: 'En formularios y ventanas',
    icon: 'edit_note',
    keys: [
      { keys: ['Enter'], label: 'Pasar al siguiente campo' },
      { keys: [MOD, 'Enter'], label: 'Guardar / confirmar' },
      { keys: ['Esc'], label: 'Cerrar sin guardar' },
    ],
  },
];

@Component({
  selector: 'sv-shortcuts-help',
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="sv-dialog-title-row">
      <span>Atajos de teclado</span>
      <mat-icon class="sc-title-icon">keyboard</mat-icon>
    </h2>
    <mat-dialog-content>
      @for (g of groups; track g.title) {
        <div class="sc-group">
          <div class="sc-group__title"><mat-icon>{{ g.icon }}</mat-icon>{{ g.title }}</div>
          @for (k of g.keys; track k.label; let i = $index) {
            <div class="sc-row" [style.animation-delay.ms]="i * 40">
              <span class="sc-label">{{ k.label }}</span>
              <span class="sc-keys">
                @for (key of k.keys; track key; let last = $last) {
                  <kbd>{{ key }}</kbd>
                  @if (!last) {
                    <span class="sc-plus">+</span>
                  }
                }
              </span>
            </div>
          }
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button mat-dialog-close class="sv-cta">Entendido</button>
    </mat-dialog-actions>
  `,
})
export class ShortcutsHelp {
  protected readonly groups = GROUPS;
}

import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  MAT_SNACK_BAR_DATA,
  MatSnackBar,
  MatSnackBarConfig,
  MatSnackBarRef,
  TextOnlySnackBar,
} from '@angular/material/snack-bar';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastData {
  message: string;
  action?: string;
  tone: ToastTone;
  duration: number;
}

const ICONS: Record<ToastTone, string> = {
  success: 'check_circle',
  error: 'error',
  warning: 'cloud_off',
  info: 'info',
};

/** Guess the tone of a plain `snackBar.open(message)` call from its wording. */
export function inferTone(message: string): ToastTone {
  const m = message.toLowerCase();
  if (/(no se pudo|error|falló|fallo|inválid|no tienes|denegad|rechaz|insuficiente)/.test(m)) return 'error';
  if (/(sin conexión|sin internet|offline|al reconectar)/.test(m)) return 'warning';
  if (/(sincroniz|enviando|cargando|nuevo pedido|notificaci)/.test(m)) return 'info';
  return 'success';
}

/** Toast card: tone icon, message, optional action and a draining timer bar. */
@Component({
  selector: 'sv-toast',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-toast', '[class]': "'sv-toast sv-toast--' + data.tone" },
  template: `
    <span class="sv-toast__icon"><mat-icon>{{ icon }}</mat-icon></span>
    <span class="sv-toast__msg">{{ data.message }}</span>
    @if (data.action) {
      <button type="button" class="sv-toast__action" (click)="ref.dismissWithAction()">{{ data.action }}</button>
    }
    <button type="button" class="sv-toast__close" aria-label="Cerrar" (click)="ref.dismiss()">
      <mat-icon>close</mat-icon>
    </button>
    @if (data.duration) {
      <span class="sv-toast__timer" [style.animation-duration.ms]="data.duration"></span>
    }
  `,
})
export class Toast {
  protected readonly data = inject<ToastData>(MAT_SNACK_BAR_DATA);
  protected readonly ref = inject(MatSnackBarRef<Toast>);
  protected readonly icon = ICONS[this.data.tone];
}

/**
 * Drop-in replacement for MatSnackBar: every existing `snackBar.open(...)` in
 * the app now renders the SurtiVentas toast (icon + colour picked from the
 * message). A plain "Cerrar" action is dropped because the toast has its own
 * close button; any other action ("Deshacer", "Ver") is kept and still fires
 * `onAction()`.
 */
@Injectable({ providedIn: 'root' })
export class SvSnackBar extends MatSnackBar {
  override open(
    message: string,
    action = '',
    config?: MatSnackBarConfig,
  ): MatSnackBarRef<TextOnlySnackBar> {
    return this.show(message, { action, ...config }) as unknown as MatSnackBarRef<TextOnlySnackBar>;
  }

  show(
    message: string,
    options: MatSnackBarConfig & { action?: string; tone?: ToastTone } = {},
  ): MatSnackBarRef<Toast> {
    const { action, tone, ...config } = options;
    const duration = config.duration ?? 3500;
    return this.openFromComponent(Toast, {
      horizontalPosition: 'end',
      verticalPosition: 'bottom',
      ...config,
      duration,
      panelClass: ['sv-toast-panel'],
      data: {
        message,
        action: action && action.toLowerCase() !== 'cerrar' ? action : undefined,
        tone: tone ?? inferTone(message),
        duration,
      } satisfies ToastData,
    });
  }
}

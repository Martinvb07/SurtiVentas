import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { AuthService } from '../../core/auth/auth.service';
import { ErrorResponse } from '../../core/models/error-response.model';
import { roleLabel } from '../users/role-ui';
import { AccountService, SecurityStatus } from './account.service';

type TwoFactorStep = 'idle' | 'scan' | 'codes' | 'disable';

/** Builds the QR as inline SVG; the library is only downloaded when someone sets up 2FA. */
async function qrSvg(text: string): Promise<string> {
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

function message(e: HttpErrorResponse, fallback: string): string {
  return (e.error as ErrorResponse | undefined)?.message ?? fallback;
}

/** The signed-in user's password and two-step verification. */
@Component({
  selector: 'app-account-security',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <div class="wh-page sec-page">
      <header class="wh-head">
        <div>
          <h1>Mi cuenta y seguridad</h1>
          <p class="subtitle">Tu contraseña y la verificación en dos pasos.</p>
        </div>
      </header>

      @if (auth.currentUser(); as u) {
        <section class="sec-card sec-who">
          <div class="sec-avatar">{{ u.fullName.slice(0, 2) }}</div>
          <div>
            <strong>{{ u.fullName }}</strong>
            <small>{{ u.email }} · {{ role() }}</small>
          </div>
          <span class="sec-badge" [class.on]="status()?.twoFactorEnabled">
            <mat-icon>{{ status()?.twoFactorEnabled ? 'verified_user' : 'gpp_maybe' }}</mat-icon>
            {{ status()?.twoFactorEnabled ? 'Cuenta protegida' : 'Protección básica' }}
          </span>
        </section>
      }

      <div class="sec-grid">
        <section class="sec-card">
          <h2><mat-icon>password</mat-icon> Cambiar contraseña</h2>
          <p class="sec-help">Al cambiarla se cierra tu sesión en los demás equipos.</p>
          <form [formGroup]="pwd" (ngSubmit)="changePassword()" class="sec-form">
            <mat-form-field appearance="outline">
              <mat-label>Contraseña actual</mat-label>
              <input matInput type="password" formControlName="current" autocomplete="current-password" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Contraseña nueva</mat-label>
              <input matInput type="password" formControlName="next" autocomplete="new-password" />
              <mat-hint>Mínimo 8 caracteres</mat-hint>
            </mat-form-field>
            <div class="sec-meter" [attr.data-level]="strength().level">
              <i></i><i></i><i></i><i></i>
              <span>{{ strength().label }}</span>
            </div>
            <mat-form-field appearance="outline">
              <mat-label>Repite la contraseña nueva</mat-label>
              <input matInput type="password" formControlName="confirm" autocomplete="new-password" />
            </mat-form-field>
            <button mat-flat-button color="primary" [disabled]="busy()">
              <mat-icon>save</mat-icon> Guardar contraseña
            </button>
          </form>
        </section>

        <section class="sec-card">
          <h2><mat-icon>phonelink_lock</mat-icon> Verificación en dos pasos</h2>
          <p class="sec-help">
            Además de la contraseña, al ingresar te pedimos un código de 6 dígitos de una app en tu celular
            (Google Authenticator, Microsoft Authenticator o Authy). Si alguien roba tu contraseña, igual no puede entrar.
          </p>

          @switch (step()) {
            @case ('idle') {
              @if (status()?.twoFactorEnabled) {
                <div class="sec-state on">
                  <mat-icon>check_circle</mat-icon>
                  <span>
                    <strong>Activada</strong>
                    <small>Te quedan {{ status()?.recoveryCodesLeft }} códigos de respaldo.</small>
                  </span>
                </div>
                <button mat-stroked-button class="sec-danger" (click)="step.set('disable')">
                  <mat-icon>no_encryption</mat-icon> Desactivar
                </button>
              } @else {
                <div class="sec-state">
                  <mat-icon>info</mat-icon>
                  <span><strong>Desactivada</strong><small>Recomendada para administradores y facturadores.</small></span>
                </div>
                <button mat-flat-button color="primary" (click)="startSetup()" [disabled]="busy()">
                  <mat-icon>qr_code_2</mat-icon> Activar
                </button>
              }
            }

            @case ('scan') {
              <ol class="sec-steps">
                <li>Abre la app de autenticación y toca <b>+</b> → <b>Escanear código QR</b>.</li>
                <li>Escanea este código:</li>
              </ol>
              <div class="sec-qr" [innerHTML]="qr()"></div>
              <details class="sec-manual">
                <summary>¿No puedes escanear? Escribe la clave</summary>
                <code>{{ secretGroups() }}</code>
              </details>
              <ol class="sec-steps" start="3">
                <li>Escribe el código de 6 dígitos que muestra la app:</li>
              </ol>
              <form [formGroup]="code" (ngSubmit)="enable()" class="sec-inline">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <input matInput class="sec-code" formControlName="code" inputmode="numeric" maxlength="6"
                         placeholder="000000" autocomplete="one-time-code" />
                </mat-form-field>
                <button mat-flat-button color="primary" [disabled]="busy()">Confirmar</button>
                <button mat-button type="button" (click)="step.set('idle')">Cancelar</button>
              </form>
            }

            @case ('codes') {
              <div class="sec-state on">
                <mat-icon>check_circle</mat-icon>
                <span><strong>¡Listo! Verificación activada</strong>
                  <small>Guarda estos códigos en un lugar seguro. Sirven para entrar si pierdes el celular; cada uno se usa una vez.</small></span>
              </div>
              <div class="sec-codes">
                @for (c of codes(); track c) { <code>{{ c }}</code> }
              </div>
              <div class="sec-actions">
                <button mat-stroked-button (click)="copyCodes()"><mat-icon>content_copy</mat-icon> Copiar</button>
                <button mat-stroked-button (click)="downloadCodes()"><mat-icon>download</mat-icon> Descargar</button>
                <button mat-flat-button color="primary" (click)="step.set('idle')">Ya los guardé</button>
              </div>
            }

            @case ('disable') {
              <p class="sec-help">Confirma con tu contraseña para desactivarla.</p>
              <form [formGroup]="off" (ngSubmit)="disable()" class="sec-inline">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Contraseña</mat-label>
                  <input matInput type="password" formControlName="password" autocomplete="current-password" />
                </mat-form-field>
                <button mat-flat-button class="sec-danger-fill" [disabled]="busy()">Desactivar</button>
                <button mat-button type="button" (click)="step.set('idle')">Cancelar</button>
              </form>
            }
          }
        </section>
      </div>
    </div>
  `,
})
export class AccountSecurityPage {
  protected readonly auth = inject(AuthService);
  private readonly account = inject(AccountService);
  private readonly fb = inject(FormBuilder);
  private readonly snack = inject(MatSnackBar);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly status = signal<SecurityStatus | null>(null);
  protected readonly step = signal<TwoFactorStep>('idle');
  protected readonly busy = signal(false);
  protected readonly qr = signal<SafeHtml | null>(null);
  protected readonly secret = signal('');
  protected readonly codes = signal<string[]>([]);
  protected readonly role = computed(() => {
    const r = this.auth.currentUser()?.role;
    return r ? roleLabel(r) : '';
  });
  protected readonly secretGroups = computed(() => this.secret().replace(/(.{4})/g, '$1 ').trim());

  protected readonly pwd = this.fb.nonNullable.group({
    current: ['', Validators.required],
    next: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', Validators.required],
  });
  protected readonly code = this.fb.nonNullable.group({ code: ['', Validators.required] });
  protected readonly off = this.fb.nonNullable.group({ password: ['', Validators.required] });

  private readonly nextValue = signal('');
  protected readonly strength = computed(() => {
    const p = this.nextValue();
    if (!p) return { level: 0, label: '' };
    let score = 0;
    if (p.length >= 8) score++;
    if (p.length >= 12) score++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
    if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) score++;
    const level = Math.max(1, score);
    return { level, label: ['', 'Débil', 'Aceptable', 'Buena', 'Muy buena'][level] };
  });

  constructor() {
    this.pwd.controls.next.valueChanges.subscribe((v) => this.nextValue.set(v));
    this.load();
  }

  protected changePassword(): void {
    const { current, next, confirm } = this.pwd.getRawValue();
    if (this.pwd.invalid) {
      this.pwd.markAllAsTouched();
      return;
    }
    if (next !== confirm) {
      this.toast('Las contraseñas nuevas no coinciden');
      return;
    }
    this.busy.set(true);
    this.account.changePassword(current, next).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.auth.replaceSession(r);
        this.pwd.reset();
        this.toast('Contraseña cambiada. Se cerraron las sesiones en otros equipos.');
      },
      error: (e) => this.fail(e, 'No se pudo cambiar la contraseña'),
    });
  }

  protected startSetup(): void {
    this.busy.set(true);
    this.account.setupTwoFactor().subscribe({
      next: async (s) => {
        this.secret.set(s.secret);
        this.qr.set(this.sanitizer.bypassSecurityTrustHtml(await qrSvg(s.otpauthUrl)));
        this.code.reset();
        this.busy.set(false);
        this.step.set('scan');
      },
      error: (e) => this.fail(e, 'No se pudo iniciar la activación'),
    });
  }

  protected enable(): void {
    if (this.code.invalid) return;
    this.busy.set(true);
    this.account.enableTwoFactor(this.code.getRawValue().code.trim()).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.codes.set(r.codes);
        this.step.set('codes');
        this.load();
      },
      error: (e) => {
        this.code.reset();
        this.fail(e, 'El código no es correcto');
      },
    });
  }

  protected disable(): void {
    if (this.off.invalid) return;
    this.busy.set(true);
    this.account.disableTwoFactor(this.off.getRawValue().password).subscribe({
      next: () => {
        this.busy.set(false);
        this.off.reset();
        this.step.set('idle');
        this.toast('Verificación en dos pasos desactivada');
        this.load();
      },
      error: (e) => this.fail(e, 'No se pudo desactivar'),
    });
  }

  protected copyCodes(): void {
    navigator.clipboard?.writeText(this.codes().join('\n')).then(() => this.toast('Códigos copiados'));
  }

  protected downloadCodes(): void {
    const text =
      `SurtiVentas — códigos de respaldo de ${this.status()?.email ?? ''}\n` +
      'Cada código sirve una sola vez.\n\n' +
      this.codes().join('\n') +
      '\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = 'surtiventas-codigos-respaldo.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  private load(): void {
    this.account.security().subscribe((s) => this.status.set(s));
  }

  private fail(e: HttpErrorResponse, fallback: string): void {
    this.busy.set(false);
    this.toast(message(e, fallback));
  }

  private toast(text: string): void {
    this.snack.open(text, 'OK', { duration: 4000 });
  }
}

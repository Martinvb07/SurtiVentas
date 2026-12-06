import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { ErrorResponse } from '../../../core/models/error-response.model';
import { greetingFor } from '../../dashboard/ui/hero/dash-hero';

/**
 * login: email + password
 * code:  6-digit code from the authenticator app (or a recovery code)
 * forgot / sent: ask for the recovery email
 * reset / done:  new password from the email link (/reset-password?token=…)
 */
type Mode = 'login' | 'code' | 'forgot' | 'sent' | 'reset' | 'done';

@Component({
  selector: 'app-login',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatIconModule,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly mode = signal<Mode>(this.route.snapshot.data['mode'] === 'reset' ? 'reset' : 'login');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly capsLock = signal(false);
  protected readonly shake = signal(false);
  protected readonly useRecovery = signal(false);
  protected readonly mailOff = signal(false);
  protected readonly greeting = greetingFor(new Date().getHours());
  protected readonly year = new Date().getFullYear();

  private challenge = '';
  private readonly resetToken = this.route.snapshot.queryParamMap.get('token') ?? '';
  private readonly codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });
  protected readonly codeForm = this.fb.nonNullable.group({
    code: ['', [Validators.required]],
  });
  protected readonly forgotForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });
  protected readonly resetForm = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', [Validators.required]],
  });

  constructor() {
    if (this.mode() === 'reset' && !this.resetToken) {
      this.errorMessage.set('El enlace no es válido. Pide uno nuevo.');
    }
  }

  protected checkCaps(event: KeyboardEvent): void {
    this.capsLock.set(event.getModifierState?.('CapsLock') ?? false);
  }

  protected go(mode: Mode): void {
    this.errorMessage.set(null);
    if (mode === 'forgot' && this.form.controls.email.valid) {
      this.forgotForm.controls.email.setValue(this.form.controls.email.value);
    }
    if (mode === 'login' && this.mode() !== 'code') {
      this.router.navigate(['/login'], { replaceUrl: true });
    }
    this.mode.set(mode);
  }

  protected submit(): void {
    if (this.form.invalid) return this.invalid(this.form);
    this.start();
    this.authService.login(this.form.getRawValue()).subscribe({
      next: (r) => {
        this.loading.set(false);
        if (r.twoFactorRequired && r.challenge) {
          this.challenge = r.challenge;
          this.codeForm.reset();
          this.useRecovery.set(false);
          this.mode.set('code');
          setTimeout(() => this.codeInput()?.nativeElement.focus());
          return;
        }
        this.enter();
      },
      error: (e) => this.fail(e, 'No se pudo iniciar sesión. Intenta de nuevo.'),
    });
  }

  protected submitCode(): void {
    if (this.codeForm.invalid) return this.invalid(this.codeForm);
    this.start();
    this.authService.verifyTwoFactor(this.challenge, this.codeForm.getRawValue().code).subscribe({
      next: () => {
        this.loading.set(false);
        this.enter();
      },
      error: (e: HttpErrorResponse) => {
        this.fail(e, 'No se pudo verificar el código.');
        if (e.status === 401 && /expir/i.test((e.error as ErrorResponse | undefined)?.message ?? '')) {
          this.mode.set('login');
        }
        this.codeForm.reset();
      },
    });
  }

  /** The app shows six digits; submit as soon as they're all there. */
  protected codeTyped(): void {
    const v = this.codeForm.controls.code.value.replace(/\D/g, '');
    if (!this.useRecovery() && v.length === 6 && !this.loading()) this.submitCode();
  }

  protected toggleRecovery(): void {
    this.useRecovery.set(!this.useRecovery());
    this.codeForm.reset();
    this.errorMessage.set(null);
    setTimeout(() => this.codeInput()?.nativeElement.focus());
  }

  protected submitForgot(): void {
    if (this.forgotForm.invalid) return this.invalid(this.forgotForm);
    this.start();
    this.authService.forgotPassword(this.forgotForm.getRawValue().email).subscribe({
      next: (r) => {
        this.loading.set(false);
        this.mailOff.set(!r.emailEnabled);
        this.mode.set('sent');
      },
      error: (e) => this.fail(e, 'No se pudo enviar el correo. Intenta de nuevo.'),
    });
  }

  protected submitReset(): void {
    const { password, confirm } = this.resetForm.getRawValue();
    if (this.resetForm.invalid) return this.invalid(this.resetForm);
    if (password !== confirm) {
      this.errorMessage.set('Las contraseñas no coinciden.');
      this.shakeCard();
      return;
    }
    this.start();
    this.authService.resetPassword(this.resetToken, password).subscribe({
      next: () => {
        this.loading.set(false);
        this.mode.set('done');
      },
      error: (e) => this.fail(e, 'No se pudo cambiar la contraseña.'),
    });
  }

  private start(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
  }

  private enter(): void {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/app';
    this.router.navigateByUrl(returnUrl);
  }

  private invalid(form: { markAllAsTouched(): void }): void {
    form.markAllAsTouched();
    this.shakeCard();
  }

  private fail(error: HttpErrorResponse, fallback: string): void {
    this.loading.set(false);
    const body = error.error as ErrorResponse | undefined;
    this.errorMessage.set(
      error.status === 0 ? 'Sin conexión con el servidor. Revisa tu internet.' : (body?.message ?? fallback),
    );
    this.shakeCard();
  }

  private shakeCard(): void {
    this.shake.set(false);
    requestAnimationFrame(() => this.shake.set(true));
    setTimeout(() => this.shake.set(false), 600);
  }
}

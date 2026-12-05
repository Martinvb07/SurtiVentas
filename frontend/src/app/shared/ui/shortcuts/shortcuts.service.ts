import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ThemeService } from '../../../core/ui/theme.service';
import { CommandPalette } from '../command-palette/command-palette';
import { ShortcutsHelp } from './shortcuts-help';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** True while the user is typing in a field (so plain letters are not shortcuts). */
function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || !!el.closest('mat-select');
}

/**
 * App-wide keyboard shortcuts (installed once by the shell):
 *
 *   Ctrl/⌘+K   command palette            N        "Nuevo …" on the current list
 *   /          focus the page search      Alt+T    light/dark mode
 *   ?          this list of shortcuts
 *
 * Inside dialogs (the repetitive billing / order forms):
 *   Enter       next field (instead of submitting half-filled forms)
 *   Ctrl+Enter  save (the dialog's main button)
 *   Esc         close
 */
@Injectable({ providedIn: 'root' })
export class ShortcutsService {
  private readonly doc = inject(DOCUMENT);
  private readonly dialog = inject(MatDialog);
  private readonly theme = inject(ThemeService);
  private installed = false;

  readonly modKey = isMac ? '⌘' : 'Ctrl';

  install(): void {
    if (this.installed) return;
    this.installed = true;
    this.doc.addEventListener('keydown', (e) => this.onKeydown(e), true);
  }

  openPalette(): void {
    if (this.dialog.openDialogs.some((d) => d.componentInstance instanceof CommandPalette)) return;
    this.dialog
      .open(CommandPalette, {
        width: '620px',
        maxWidth: 'calc(100vw - 24px)',
        position: { top: '12vh' },
        panelClass: ['sv-dialog', 'sv-palette-dialog'],
        autoFocus: 'input',
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === 'shortcuts') this.openHelp();
      });
  }

  openHelp(): void {
    if (this.dialog.openDialogs.some((d) => d.componentInstance instanceof ShortcutsHelp)) return;
    this.dialog.open(ShortcutsHelp, { width: '520px', maxWidth: 'calc(100vw - 24px)' });
  }

  private onKeydown(e: KeyboardEvent): void {
    const mod = isMac ? e.metaKey : e.ctrlKey;

    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.openPalette();
      return;
    }

    const dialogEl = (e.target as HTMLElement | null)?.closest?.('.mat-mdc-dialog-container');
    if (dialogEl && !dialogEl.querySelector('sv-command-palette')) {
      if (e.key === 'Enter' && mod) {
        e.preventDefault();
        this.primaryButton(dialogEl)?.click();
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !mod && this.moveToNextField(e, dialogEl)) {
        return;
      }
    }

    if (this.dialog.openDialogs.length) return;

    if (e.altKey && !mod && e.code === 'KeyT') {
      e.preventDefault();
      this.theme.toggle();
      return;
    }
    if (isTyping(e.target) || mod || e.altKey) return;

    if (e.key === '?') {
      e.preventDefault();
      this.openHelp();
    } else if (e.key === '/') {
      const search = this.doc.querySelector<HTMLInputElement>('.shell .content .filters input, .shell .content input[matInput]');
      if (search) {
        e.preventDefault();
        search.focus();
        search.select();
      }
    } else if (e.key === 'n' || e.key === 'N') {
      const create = this.doc.querySelector<HTMLButtonElement>('.shell .content .new-button:not([disabled])');
      if (create) {
        e.preventDefault();
        create.click();
      }
    }
  }

  /** The dialog's main action: a submit button, else the last filled/CTA button in the actions row. */
  private primaryButton(dialogEl: Element): HTMLButtonElement | null {
    const actions = dialogEl.querySelector('mat-dialog-actions, .mat-mdc-dialog-actions') ?? dialogEl;
    const candidates = Array.from(
      actions.querySelectorAll<HTMLButtonElement>(
        'button[type="submit"], button.mat-mdc-unelevated-button, button.mat-mdc-raised-button',
      ),
    ).filter((b) => !b.disabled);
    return candidates[candidates.length - 1] ?? null;
  }

  /** Enter on a field jumps to the next one; returns false when Enter should keep its default. */
  private moveToNextField(e: KeyboardEvent, dialogEl: Element): boolean {
    const el = e.target as HTMLElement;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON') return false;
    // Let open autocompletes / selects consume Enter themselves.
    if (el.getAttribute('aria-expanded') === 'true') return false;
    if (el.tagName !== 'INPUT' && !el.closest('mat-select')) return false;

    const fields = Array.from(
      dialogEl.querySelectorAll<HTMLElement>('input:not([type=hidden]):not([disabled]), mat-select:not(.mat-mdc-select-disabled), textarea:not([disabled])'),
    ).filter((f) => f.offsetParent !== null);
    const current = el.closest('mat-select') ?? el;
    const i = fields.indexOf(current as HTMLElement);
    if (i < 0) return false;
    e.preventDefault();
    const next = fields[i + 1];
    if (next) next.focus();
    else this.primaryButton(dialogEl)?.focus();
    return true;
  }
}

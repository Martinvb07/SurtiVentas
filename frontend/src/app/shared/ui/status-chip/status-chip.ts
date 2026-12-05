import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export type StatusKind = 'order' | 'purchase' | 'invoice' | 'active';
export type StatusTone = 'neutral' | 'info' | 'progress' | 'warning' | 'success' | 'danger';

interface StatusDef {
  label: string;
  icon: string;
  tone: StatusTone;
}

const ORDER: Record<string, StatusDef> = {
  POR_CONFIRMAR: { label: 'Por confirmar', icon: 'hourglass_top', tone: 'warning' },
  CREADO: { label: 'Creado', icon: 'edit_note', tone: 'neutral' },
  PENDIENTE_APROBACION: { label: 'Por aprobar', icon: 'hourglass_top', tone: 'warning' },
  APROBADO: { label: 'Aprobado', icon: 'thumb_up', tone: 'info' },
  EN_ALISTAMIENTO: { label: 'Alistando', icon: 'inventory', tone: 'progress' },
  ALISTADO: { label: 'Alistado', icon: 'checklist', tone: 'info' },
  ASIGNADO_RUTA: { label: 'En ruta', icon: 'local_shipping', tone: 'progress' },
  ENTREGADO: { label: 'Entregado', icon: 'task_alt', tone: 'success' },
  NOVEDAD: { label: 'Novedad', icon: 'report', tone: 'danger' },
  FACTURADO: { label: 'Facturado', icon: 'receipt_long', tone: 'success' },
  PAGADO: { label: 'Pagado', icon: 'paid', tone: 'success' },
  CARTERA_PENDIENTE: { label: 'Cartera', icon: 'account_balance_wallet', tone: 'warning' },
  CANCELADO: { label: 'Cancelado', icon: 'block', tone: 'danger' },
};

const PURCHASE: Record<string, StatusDef> = {
  BORRADOR: { label: 'Borrador', icon: 'edit_note', tone: 'neutral' },
  ENVIADA: { label: 'Enviada', icon: 'send', tone: 'progress' },
  RECIBIDA: { label: 'Recibida', icon: 'move_to_inbox', tone: 'info' },
  INGRESADA: { label: 'Ingresada', icon: 'inventory_2', tone: 'success' },
  CANCELADA: { label: 'Cancelada', icon: 'block', tone: 'danger' },
};

const INVOICE: Record<string, StatusDef> = {
  PENDIENTE: { label: 'Pendiente', icon: 'schedule', tone: 'warning' },
  PARCIAL: { label: 'Abonada', icon: 'pending', tone: 'progress' },
  PAGADA: { label: 'Pagada', icon: 'check_circle', tone: 'success' },
  VENCIDA: { label: 'Vencida', icon: 'event_busy', tone: 'danger' },
};

const ACTIVE: Record<string, StatusDef> = {
  true: { label: 'Activo', icon: 'check_circle', tone: 'success' },
  false: { label: 'Inactivo', icon: 'do_not_disturb_on', tone: 'neutral' },
};

const TABLES: Record<StatusKind, Record<string, StatusDef>> = {
  order: ORDER,
  purchase: PURCHASE,
  invoice: INVOICE,
  active: ACTIVE,
};

export function statusDef(kind: StatusKind, value: string): StatusDef {
  return TABLES[kind][value] ?? { label: value, icon: 'circle', tone: 'neutral' };
}

/**
 * Coloured pill with an icon for any status in the app (orders, purchase
 * orders, invoices, active/inactive). One place decides label, icon and tone,
 * so every table and dialog speaks the same visual language.
 *
 *   <sv-status kind="order" [value]="o.status" />
 */
@Component({
  selector: 'sv-status',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'sv-status',
    '[class]': "'sv-status sv-tone-' + def().tone",
    '[attr.title]': 'def().label',
  },
  template: `<mat-icon>{{ def().icon }}</mat-icon><span>{{ label() || def().label }}</span>`,
})
export class StatusChip {
  readonly kind = input<StatusKind>('order');
  readonly value = input.required<string | boolean>();
  /** Optional text override (keeps icon and colour). */
  readonly label = input<string>();

  protected readonly def = computed(() => statusDef(this.kind(), String(this.value())));
}

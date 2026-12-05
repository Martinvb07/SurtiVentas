import { Injectable, inject } from '@angular/core';
import { catchError, firstValueFrom, of } from 'rxjs';
import { formatMoney } from '../../shared/ui/money/money.pipe';
import { OrderLine } from '../orders/models/order.model';
import { OrdersService } from '../orders/orders.service';
import { Invoice } from './models/invoice.model';

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const date = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const METHODS: Record<string, string> = {
  EFECTIVO: 'Efectivo',
  NEQUI: 'Nequi',
  DAVIPLATA: 'Daviplata',
  TRANSFERENCIA: 'Transferencia',
  TARJETA: 'Tarjeta',
  OTRO: 'Otro',
};

/**
 * Prints an invoice on a branded, print-ready page (logo, store, products,
 * totals and payments). It renders into a hidden iframe and opens the system
 * print dialog — from there it can be printed or saved as PDF. Works the same
 * in the browser and in the desktop app.
 */
@Injectable({ providedIn: 'root' })
export class InvoicePrintService {
  private readonly orders = inject(OrdersService);

  async print(invoice: Invoice): Promise<void> {
    // Product lines come from the order; buyers may not be allowed to read it,
    // in which case the invoice prints without the detail table.
    const order = await firstValueFrom(this.orders.getById(invoice.orderId).pipe(catchError(() => of(null))));
    const html = this.render(invoice, order?.lines ?? []);

    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(frame);
    const doc = frame.contentDocument!;
    doc.open();
    doc.write(html);
    doc.close();

    await new Promise<void>((resolve) => {
      const img = doc.querySelector('img');
      if (!img || img.complete) return resolve();
      img.onload = img.onerror = () => resolve();
      setTimeout(resolve, 1500);
    });

    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 1000);
  }

  private render(i: Invoice, lines: OrderLine[]): string {
    const logo = `${location.origin}/icons/logo-horizontal.png`;
    const status = i.status === 'PAGADA' ? 'Pagada' : i.overdue ? 'Vencida' : i.status === 'PARCIAL' ? 'Abonada' : 'Pendiente';
    const statusClass = i.status === 'PAGADA' ? 'ok' : i.overdue ? 'bad' : 'warn';

    const rows = lines
      .map(
        (l, n) => `<tr>
          <td class="n">${n + 1}</td>
          <td><strong>${esc(l.productName)}</strong><span class="sku">${esc(l.productSku)}</span></td>
          <td class="r">${l.quantity}</td>
          <td class="r">${formatMoney(l.unitPrice)}</td>
          <td class="r">${formatMoney(l.quantity * l.unitPrice)}</td>
        </tr>`,
      )
      .join('');

    const payments = i.payments
      .map(
        (p) => `<tr>
          <td>${date(p.paidAt)}</td>
          <td>${esc(METHODS[p.method] ?? p.method)}${p.reference ? ` · ${esc(p.reference)}` : ''}</td>
          <td class="r">${formatMoney(p.amount)}</td>
        </tr>`,
      )
      .join('');

    return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>Factura ${esc(i.invoiceNumber)} — ${esc(i.customerName)}</title>
<style>
  @page { size: letter; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Manrope Variable', 'Segoe UI', system-ui, sans-serif; color: #1c2733; font-size: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .bar { height: 6px; background: linear-gradient(90deg, #1b4a7a 0 62%, #e89b2e 62% 100%); border-radius: 3px; margin-bottom: 22px; }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
  header img { height: 46px; }
  .doc { text-align: right; }
  .doc h1 { margin: 0; font-size: 26px; letter-spacing: -0.5px; color: #14304f; }
  .doc .num { font-size: 15px; font-weight: 800; color: #e48f1c; }
  .pill { display: inline-block; margin-top: 6px; padding: 3px 10px; border-radius: 999px; font-weight: 800; font-size: 11px; }
  .pill.ok { background: #e4f3ec; color: #2f9e68; } .pill.warn { background: #fbf0dc; color: #b26a12; } .pill.bad { background: #f9e8e6; color: #c4483a; }
  .meta { display: grid; grid-template-columns: 1.4fr 1fr 1fr 1fr; gap: 0; margin: 24px 0; border: 1px solid #e2e7ed; border-radius: 12px; overflow: hidden; }
  .meta div { padding: 10px 14px; border-right: 1px solid #e2e7ed; }
  .meta div:last-child { border-right: 0; }
  .meta span { display: block; font-size: 9.5px; font-weight: 800; letter-spacing: .8px; text-transform: uppercase; color: #8794a3; margin-bottom: 3px; }
  .meta strong { font-size: 13px; }
  h2 { font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: #5b6b7b; margin: 22px 0 8px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 9.5px; letter-spacing: .8px; text-transform: uppercase; color: #5b6b7b; background: #f5f6f8; padding: 8px 10px; }
  td { padding: 9px 10px; border-bottom: 1px solid #eef1f5; vertical-align: top; }
  .r { text-align: right; white-space: nowrap; } .n { color: #8794a3; width: 28px; }
  .sku { display: block; font-size: 10px; color: #8794a3; margin-top: 1px; }
  .totals { margin: 16px 0 0 auto; width: 280px; }
  .totals div { display: flex; justify-content: space-between; padding: 6px 2px; }
  .totals .big { margin-top: 6px; padding: 10px 14px; border-radius: 10px; background: #14304f; color: #fff; font-size: 15px; font-weight: 800; }
  .totals .due { color: #c4483a; font-weight: 800; }
  .empty { color: #8794a3; font-style: italic; }
  footer { margin-top: 40px; padding-top: 12px; border-top: 1px dashed #d8dee6; display: flex; justify-content: space-between; color: #8794a3; font-size: 10.5px; }
</style></head><body>
  <div class="bar"></div>
  <header>
    <img src="${logo}" alt="SurtiVentas">
    <div class="doc">
      <h1>Factura</h1>
      <div class="num">${esc(i.invoiceNumber)}</div>
      <span class="pill ${statusClass}">${status}</span>
    </div>
  </header>

  <section class="meta">
    <div><span>Cliente</span><strong>${esc(i.customerName)}</strong></div>
    <div><span>Pedido</span><strong>${esc(i.orderNumber)}</strong></div>
    <div><span>Emitida</span><strong>${date(i.issuedAt)}</strong></div>
    <div><span>Vence</span><strong>${date(i.dueDate)}</strong></div>
  </section>

  <h2>Detalle</h2>
  ${
    rows
      ? `<table><thead><tr><th></th><th>Producto</th><th class="r">Cant.</th><th class="r">Precio unit.</th><th class="r">Subtotal</th></tr></thead><tbody>${rows}</tbody></table>`
      : `<p class="empty">El detalle de productos está en el pedido ${esc(i.orderNumber)}.</p>`
  }

  <div class="totals">
    <div><span>Total</span><strong>${formatMoney(i.totalAmount)}</strong></div>
    <div><span>Pagado</span><strong>${formatMoney(i.paidAmount)}</strong></div>
    <div class="big"><span>Saldo</span><span>${formatMoney(i.balance)}</span></div>
  </div>

  ${
    payments
      ? `<h2>Abonos</h2><table><thead><tr><th>Fecha</th><th>Medio</th><th class="r">Valor</th></tr></thead><tbody>${payments}</tbody></table>`
      : ''
  }

  <footer>
    <span>SurtiVentas · surtiventas.co</span>
    <span>Impresa el ${new Date().toLocaleString('es-CO')}</span>
  </footer>
</body></html>`;
  }
}

package com.surtiventas.backend.billing;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.order.OrderLine;
import com.surtiventas.backend.order.OrderService;
import com.surtiventas.backend.report.Brand;
import com.surtiventas.backend.report.PdfBits;
import com.surtiventas.backend.report.PdfFooter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * The invoice as a real PDF file (not a print dialog), so it can be attached to
 * an email or shared on WhatsApp. Same look as the printed invoice.
 */
@Service
@RequiredArgsConstructor
public class InvoicePdfService {

    private final InvoiceService invoiceService;
    private final OrderService orderService;

    public record InvoicePdf(String fileName, byte[] data) {
    }

    /** A salesperson may only download the invoices of their own stores. */
    @Transactional(readOnly = true)
    public InvoicePdf render(Long invoiceId, com.surtiventas.backend.security.CustomUserDetails user) {
        if (user != null && user.getUser().getRole() == com.surtiventas.backend.user.Role.VENDEDOR) {
            Invoice inv = invoiceService.findDetail(invoiceId);
            var seller = inv.getCustomer().getSeller();
            if (seller == null || !seller.getId().equals(user.getId())) {
                throw new com.surtiventas.backend.common.exception.ApiException(
                        org.springframework.http.HttpStatus.FORBIDDEN, "Esta factura es de una tienda de otro vendedor");
            }
        }
        return render(invoiceId);
    }

    @Transactional(readOnly = true)
    public InvoicePdf render(Long invoiceId) {
        Invoice inv = invoiceService.findDetail(invoiceId);
        Order order = orderService.findById(inv.getOrder().getId());
        Customer c = inv.getCustomer();
        LocalDate today = Brand.today();
        boolean overdue = inv.getStatus() != InvoiceStatus.PAGADA && inv.getDueDate() != null && inv.getDueDate().isBefore(today);

        Document doc = new Document(PageSize.LETTER, 40, 40, 36, 44);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PdfWriter writer = PdfWriter.getInstance(doc, out);
        writer.setPageEvent(new PdfFooter("Factura " + inv.getInvoiceNumber()));
        doc.open();

        // Header: logo | "Factura" + number + status
        PdfPTable head = new PdfPTable(new float[]{1, 1});
        head.setWidthPercentage(100);
        Image logo = Brand.logo(34);
        PdfPCell logoCell = logo == null ? new PdfPCell(new Phrase("SurtiVentas", Brand.font(18, Font.BOLD, Brand.NAVY)))
                : new PdfPCell(logo, false);
        logoCell.setBorder(Rectangle.NO_BORDER);
        head.addCell(logoCell);
        PdfPCell docCell = new PdfPCell();
        docCell.setBorder(Rectangle.NO_BORDER);
        Paragraph t = new Paragraph("Factura", Brand.font(22, Font.BOLD, Brand.NAVY));
        t.setAlignment(Element.ALIGN_RIGHT);
        Paragraph n = new Paragraph(inv.getInvoiceNumber(), Brand.font(12, Font.BOLD, Brand.AMBER));
        n.setAlignment(Element.ALIGN_RIGHT);
        String status = inv.getStatus() == InvoiceStatus.PAGADA ? "PAGADA" : overdue ? "VENCIDA"
                : inv.getStatus() == InvoiceStatus.PARCIAL ? "ABONADA" : "PENDIENTE";
        Color statusColor = inv.getStatus() == InvoiceStatus.PAGADA ? Brand.SUCCESS : overdue ? Brand.DANGER : Brand.AMBER;
        Paragraph s = new Paragraph(status, Brand.font(9, Font.BOLD, statusColor));
        s.setAlignment(Element.ALIGN_RIGHT);
        docCell.addElement(t);
        docCell.addElement(n);
        docCell.addElement(s);
        head.addCell(docCell);
        doc.add(head);
        doc.add(PdfBits.bar(doc.getPageSize().getWidth() - 80));

        // Meta
        PdfPTable meta = new PdfPTable(new float[]{1.6f, 1, 1, 1});
        meta.setWidthPercentage(100);
        meta.setSpacingBefore(14);
        String store = c.getStoreName() + (c.getAddress() == null ? "" : "\n" + c.getAddress());
        meta.addCell(PdfBits.label("Cliente", store));
        meta.addCell(PdfBits.label("Pedido", order.getOrderNumber()));
        meta.addCell(PdfBits.label("Emitida", Brand.date(inv.getIssuedAt() == null ? null
                : inv.getIssuedAt().atZone(Brand.ZONE).toLocalDate())));
        meta.addCell(PdfBits.label("Vence", Brand.date(inv.getDueDate())));
        doc.add(meta);

        // Lines
        Paragraph detail = new Paragraph("DETALLE", Brand.font(8, Font.BOLD, Brand.MUTED));
        detail.setSpacingBefore(16);
        detail.setSpacingAfter(6);
        doc.add(detail);
        PdfPTable lines = new PdfPTable(new float[]{0.4f, 4, 0.9f, 1.4f, 1.5f});
        lines.setWidthPercentage(100);
        lines.setHeaderRows(1);
        for (String h : new String[]{"", "Producto", "Cant.", "Precio unit.", "Subtotal"}) {
            PdfPCell cell = new PdfPCell(new Phrase(h.toUpperCase(), Brand.font(7.5f, Font.BOLD, Brand.MUTED)));
            cell.setBackgroundColor(Brand.HEAD_BG);
            cell.setBorder(Rectangle.NO_BORDER);
            cell.setPadding(6);
            cell.setHorizontalAlignment(h.equals("Producto") || h.isEmpty() ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT);
            lines.addCell(cell);
        }
        int i = 1;
        for (OrderLine l : order.getLines()) {
            lines.addCell(line(String.valueOf(i++), Element.ALIGN_LEFT, Brand.MUTED));
            Phrase p = new Phrase(l.getProduct().getName(), Brand.font(9, Font.BOLD, Brand.INK));
            p.add(new Phrase("\n" + l.getProduct().getSku(), Brand.font(7.5f, Font.NORMAL, Brand.MUTED)));
            if (l.getPriceNote() != null) {
                p.add(new Phrase("  ·  " + l.getPriceNote()
                        + (l.getListPrice() != null ? " (antes " + Brand.money(l.getListPrice()) + ")" : ""),
                        Brand.font(7.5f, Font.BOLD, Brand.SUCCESS)));
            }
            PdfPCell pc = new PdfPCell(p);
            pc.setBorder(Rectangle.BOTTOM);
            pc.setBorderColor(Brand.LINE);
            pc.setPadding(6);
            lines.addCell(pc);
            lines.addCell(line(String.valueOf(l.getQuantity()), Element.ALIGN_RIGHT, Brand.INK));
            lines.addCell(line(Brand.money(l.getUnitPrice()), Element.ALIGN_RIGHT, Brand.INK));
            lines.addCell(line(Brand.money(l.getSubtotal()), Element.ALIGN_RIGHT, Brand.INK));
        }
        doc.add(lines);

        // Totals
        PdfPTable totals = new PdfPTable(new float[]{1, 1});
        totals.setTotalWidth(230);
        totals.setLockedWidth(true);
        totals.setHorizontalAlignment(Element.ALIGN_RIGHT);
        totals.setSpacingBefore(12);
        BigDecimal discount = order.getDiscountAmount() == null ? BigDecimal.ZERO : order.getDiscountAmount();
        if (discount.signum() > 0) {
            total(totals, "Subtotal", Brand.money(inv.getTotalAmount().add(discount)), Brand.INK, false);
            total(totals, order.getDiscountNote() == null ? "Descuento" : order.getDiscountNote(),
                    "− " + Brand.money(discount), Brand.SUCCESS, false);
        }
        total(totals, "Total", Brand.money(inv.getTotalAmount()), Brand.INK, false);
        total(totals, "Abonado", Brand.money(inv.getPaidAmount()), Brand.SUCCESS, false);
        if (inv.getCreditedAmount() != null && inv.getCreditedAmount().signum() > 0) {
            total(totals, "Devoluciones (notas crédito)", "− " + Brand.money(inv.getCreditedAmount()), Brand.SUCCESS, false);
        }
        BigDecimal balance = inv.getBalance();
        total(totals, "Saldo pendiente", Brand.money(balance), balance.signum() > 0 ? Brand.DANGER : Brand.SUCCESS, true);
        doc.add(totals);

        // Payments
        if (!inv.getPayments().isEmpty()) {
            Paragraph ph = new Paragraph("ABONOS", Brand.font(8, Font.BOLD, Brand.MUTED));
            ph.setSpacingBefore(16);
            ph.setSpacingAfter(6);
            doc.add(ph);
            PdfPTable pays = new PdfPTable(new float[]{1.2f, 2.5f, 1.2f});
            pays.setWidthPercentage(100);
            for (Payment pay : inv.getPayments()) {
                pays.addCell(line(Brand.date(pay.getPaidAt().atZone(Brand.ZONE).toLocalDate()), Element.ALIGN_LEFT, Brand.INK));
                pays.addCell(line(methodLabel(pay.getMethod()) + (pay.getReference() == null ? "" : " · " + pay.getReference()),
                        Element.ALIGN_LEFT, Brand.INK));
                pays.addCell(line(Brand.money(pay.getAmount()), Element.ALIGN_RIGHT, Brand.INK));
            }
            doc.add(pays);
        }

        Paragraph thanks = new Paragraph("Gracias por su compra.", Brand.font(9, Font.ITALIC, Brand.MUTED));
        thanks.setSpacingBefore(28);
        doc.add(thanks);
        doc.close();
        return new InvoicePdf("Factura-" + inv.getInvoiceNumber() + ".pdf", out.toByteArray());
    }

    static String methodLabel(PaymentMethod m) {
        return switch (m) {
            case EFECTIVO -> "Efectivo";
            case NEQUI -> "Nequi";
            case DAVIPLATA -> "Daviplata";
            case TRANSFERENCIA -> "Transferencia";
            case TARJETA -> "Tarjeta";
            case OTRO -> "Otro";
        };
    }

    static PdfPCell line(String text, int align, Color color) {
        PdfPCell cell = new PdfPCell(new Phrase(text, Brand.font(9, Font.NORMAL, color)));
        cell.setBorder(Rectangle.BOTTOM);
        cell.setBorderColor(Brand.LINE);
        cell.setPadding(6);
        cell.setHorizontalAlignment(align);
        return cell;
    }

    static void total(PdfPTable t, String label, String value, Color color, boolean big) {
        Font lf = Brand.font(big ? 10.5f : 9, big ? Font.BOLD : Font.NORMAL, big ? Color.WHITE : Brand.MUTED);
        Font vf = Brand.font(big ? 11.5f : 9.5f, Font.BOLD, big ? Color.WHITE : color);
        PdfPCell a = new PdfPCell(new Phrase(label, lf));
        PdfPCell b = new PdfPCell(new Phrase(value, vf));
        for (PdfPCell cell : new PdfPCell[]{a, b}) {
            cell.setBorder(Rectangle.NO_BORDER);
            cell.setPadding(big ? 8 : 4);
            if (big) {
                cell.setBackgroundColor(big && color == Brand.DANGER ? Brand.DANGER : Brand.NAVY);
            }
        }
        b.setHorizontalAlignment(Element.ALIGN_RIGHT);
        t.addCell(a);
        t.addCell(b);
    }
}

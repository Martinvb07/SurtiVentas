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
import com.surtiventas.backend.report.Brand;
import com.surtiventas.backend.report.PdfBits;
import com.surtiventas.backend.report.PdfFooter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;

/** The credit note (devolución) as a PDF, with the same look as the invoice. */
@Service
@RequiredArgsConstructor
public class CreditNotePdfService {

    private final CreditNoteService creditNoteService;

    @Transactional(readOnly = true)
    public InvoicePdfService.InvoicePdf render(Long id) {
        CreditNote note = creditNoteService.findDetail(id);
        Invoice inv = note.getInvoice();
        Customer c = note.getCustomer();

        Document doc = new Document(PageSize.LETTER, 40, 40, 36, 44);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PdfWriter writer = PdfWriter.getInstance(doc, out);
        writer.setPageEvent(new PdfFooter("Nota crédito " + note.getNoteNumber()));
        doc.open();

        PdfPTable head = new PdfPTable(new float[]{1, 1});
        head.setWidthPercentage(100);
        Image logo = Brand.logo(34);
        PdfPCell logoCell = logo == null ? new PdfPCell(new Phrase("SurtiVentas", Brand.font(18, Font.BOLD, Brand.NAVY)))
                : new PdfPCell(logo, false);
        logoCell.setBorder(Rectangle.NO_BORDER);
        head.addCell(logoCell);
        PdfPCell docCell = new PdfPCell();
        docCell.setBorder(Rectangle.NO_BORDER);
        Paragraph t = new Paragraph("Nota crédito", Brand.font(22, Font.BOLD, Brand.NAVY));
        t.setAlignment(Element.ALIGN_RIGHT);
        Paragraph n = new Paragraph(note.getNoteNumber(), Brand.font(12, Font.BOLD, Brand.AMBER));
        n.setAlignment(Element.ALIGN_RIGHT);
        Paragraph s = new Paragraph("DEVOLUCIÓN DE MERCANCÍA", Brand.font(9, Font.BOLD, Brand.MUTED));
        s.setAlignment(Element.ALIGN_RIGHT);
        docCell.addElement(t);
        docCell.addElement(n);
        docCell.addElement(s);
        head.addCell(docCell);
        doc.add(head);
        doc.add(PdfBits.bar(doc.getPageSize().getWidth() - 80));

        PdfPTable meta = new PdfPTable(new float[]{1.6f, 1, 1, 1.2f});
        meta.setWidthPercentage(100);
        meta.setSpacingBefore(14);
        meta.addCell(PdfBits.label("Cliente", c.getStoreName() + (c.getAddress() == null ? "" : "\n" + c.getAddress())));
        meta.addCell(PdfBits.label("Factura", inv.getInvoiceNumber()));
        meta.addCell(PdfBits.label("Fecha", Brand.date(note.getCreatedAt().atZone(Brand.ZONE).toLocalDate())));
        meta.addCell(PdfBits.label("Registró", note.getCreatedBy().getFullName()));
        doc.add(meta);

        Paragraph reason = new Paragraph();
        reason.setSpacingBefore(12);
        reason.add(new Phrase("Motivo: ", Brand.font(9, Font.BOLD, Brand.INK)));
        reason.add(new Phrase(note.getReason(), Brand.font(9, Font.NORMAL, Brand.INK)));
        doc.add(reason);

        Paragraph detail = new Paragraph("PRODUCTOS DEVUELTOS", Brand.font(8, Font.BOLD, Brand.MUTED));
        detail.setSpacingBefore(14);
        detail.setSpacingAfter(6);
        doc.add(detail);
        PdfPTable lines = new PdfPTable(new float[]{4, 0.9f, 1.4f, 1.5f, 1.4f});
        lines.setWidthPercentage(100);
        lines.setHeaderRows(1);
        for (String h : new String[]{"Producto", "Cant.", "Precio unit.", "Subtotal", "Inventario"}) {
            PdfPCell cell = new PdfPCell(new Phrase(h.toUpperCase(), Brand.font(7.5f, Font.BOLD, Brand.MUTED)));
            cell.setBackgroundColor(Brand.HEAD_BG);
            cell.setBorder(Rectangle.NO_BORDER);
            cell.setPadding(6);
            cell.setHorizontalAlignment(h.equals("Producto") ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT);
            lines.addCell(cell);
        }
        for (CreditNoteLine l : note.getLines()) {
            Phrase p = new Phrase(l.getProduct().getName(), Brand.font(9, Font.BOLD, Brand.INK));
            p.add(new Phrase("\n" + l.getProduct().getSku(), Brand.font(7.5f, Font.NORMAL, Brand.MUTED)));
            PdfPCell pc = new PdfPCell(p);
            pc.setBorder(Rectangle.BOTTOM);
            pc.setBorderColor(Brand.LINE);
            pc.setPadding(6);
            lines.addCell(pc);
            lines.addCell(InvoicePdfService.line(String.valueOf(l.getQuantity()), Element.ALIGN_RIGHT, Brand.INK));
            lines.addCell(InvoicePdfService.line(Brand.money(l.getUnitPrice()), Element.ALIGN_RIGHT, Brand.INK));
            lines.addCell(InvoicePdfService.line(Brand.money(l.getSubtotal()), Element.ALIGN_RIGHT, Brand.INK));
            lines.addCell(InvoicePdfService.line(l.isRestocked() ? "Reingresa" : "De baja", Element.ALIGN_RIGHT,
                    l.isRestocked() ? Brand.SUCCESS : Brand.DANGER));
        }
        doc.add(lines);

        PdfPTable totals = new PdfPTable(new float[]{1.3f, 1});
        totals.setTotalWidth(250);
        totals.setLockedWidth(true);
        totals.setHorizontalAlignment(Element.ALIGN_RIGHT);
        totals.setSpacingBefore(12);
        InvoicePdfService.total(totals, "Valor devuelto", Brand.money(note.getTotalAmount()), Brand.INK, false);
        InvoicePdfService.total(totals, "Descontado de la factura", Brand.money(note.getAppliedAmount()), Brand.SUCCESS, false);
        if (note.getRefundAmount().signum() > 0) {
            InvoicePdfService.total(totals, "A devolver a la tienda", Brand.money(note.getRefundAmount()), Brand.INK, true);
        }
        InvoicePdfService.total(totals, "Nuevo saldo de la factura", Brand.money(inv.getBalance().max(java.math.BigDecimal.ZERO)),
                inv.getBalance().signum() > 0 ? Brand.DANGER : Brand.SUCCESS, note.getRefundAmount().signum() <= 0);
        doc.add(totals);

        doc.close();
        return new InvoicePdfService.InvoicePdf("NotaCredito-" + note.getNoteNumber() + ".pdf", out.toByteArray());
    }
}

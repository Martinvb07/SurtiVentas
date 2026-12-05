package com.surtiventas.backend.report;

import com.lowagie.text.Font;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;

/** Small shared PDF pieces. */
public final class PdfBits {

    private PdfBits() {
    }

    /** The navy/amber brand bar under the header. */
    public static PdfPTable bar(float width) {
        PdfPTable bar = new PdfPTable(new float[]{62, 38});
        bar.setTotalWidth(width);
        bar.setWidthPercentage(100);
        bar.setSpacingBefore(8);
        PdfPCell a = new PdfPCell();
        a.setFixedHeight(4);
        a.setBorder(Rectangle.NO_BORDER);
        a.setBackgroundColor(Brand.NAVY);
        PdfPCell b = new PdfPCell();
        b.setFixedHeight(4);
        b.setBorder(Rectangle.NO_BORDER);
        b.setBackgroundColor(Brand.AMBER);
        bar.addCell(a);
        bar.addCell(b);
        return bar;
    }

    public static PdfPCell label(String label, String value) {
        PdfPCell cell = new PdfPCell();
        cell.setBorderColor(Brand.LINE);
        cell.setPadding(7);
        Phrase l = new Phrase(label.toUpperCase() + "\n", Brand.font(7, Font.BOLD, Brand.MUTED));
        l.add(new Phrase(value, Brand.font(10, Font.BOLD, Brand.INK)));
        cell.setPhrase(l);
        return cell;
    }
}

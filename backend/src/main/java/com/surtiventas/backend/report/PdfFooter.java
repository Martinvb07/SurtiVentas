package com.surtiventas.backend.report;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.ColumnText;
import com.lowagie.text.pdf.PdfPageEventHelper;
import com.lowagie.text.pdf.PdfWriter;

/** "SurtiVentas · <title>" on the left and the page number on the right of every page. */
public class PdfFooter extends PdfPageEventHelper {

    private final String title;

    public PdfFooter(String title) {
        this.title = title;
    }

    @Override
    public void onEndPage(PdfWriter writer, Document document) {
        Font f = Brand.font(7.5f, Font.NORMAL, Brand.MUTED);
        float y = document.bottom() - 18;
        ColumnText.showTextAligned(writer.getDirectContent(), Element.ALIGN_LEFT,
                new Phrase("SurtiVentas · " + title, f), document.left(), y, 0);
        ColumnText.showTextAligned(writer.getDirectContent(), Element.ALIGN_RIGHT,
                new Phrase("Página " + writer.getPageNumber(), f), document.right(), y, 0);
    }
}

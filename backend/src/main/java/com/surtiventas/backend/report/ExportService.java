package com.surtiventas.backend.report;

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
import com.surtiventas.backend.report.dto.ExportColumn;
import com.surtiventas.backend.report.dto.ExportRequest;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.HorizontalAlignment;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFCellStyle;
import org.apache.poi.xssf.usermodel.XSSFColor;
import org.apache.poi.xssf.usermodel.XSSFFont;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/** Turns any list (columns + rows) into a branded Excel workbook or PDF report. */
@Service
public class ExportService {

    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("d/MM/yyyy h:mm a");

    // ---------------------------------------------------------------- Excel

    public byte[] xlsx(ExportRequest req) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet(safeSheetName(req.title()));
            List<ExportColumn> cols = req.columns();

            XSSFFont titleFont = wb.createFont();
            titleFont.setBold(true);
            titleFont.setFontHeightInPoints((short) 15);
            titleFont.setColor(new XSSFColor(Brand.NAVY, null));
            CellStyle titleStyle = wb.createCellStyle();
            titleStyle.setFont(titleFont);

            XSSFFont mutedFont = wb.createFont();
            mutedFont.setColor(new XSSFColor(Brand.MUTED, null));
            CellStyle mutedStyle = wb.createCellStyle();
            mutedStyle.setFont(mutedFont);

            XSSFFont headFont = wb.createFont();
            headFont.setBold(true);
            headFont.setColor(IndexedColors.WHITE.getIndex());
            XSSFCellStyle head = wb.createCellStyle();
            head.setFont(headFont);
            head.setFillForegroundColor(new XSSFColor(Brand.NAVY, null));
            head.setFillPattern(FillPatternType.SOLID_FOREGROUND);

            short moneyFmt = wb.createDataFormat().getFormat("\"$\" #,##0");
            short numberFmt = wb.createDataFormat().getFormat("#,##0.##");
            short dateFmt = wb.createDataFormat().getFormat("d/mm/yyyy");
            CellStyle text = wb.createCellStyle();
            CellStyle money = wb.createCellStyle();
            money.setDataFormat(moneyFmt);
            CellStyle number = wb.createCellStyle();
            number.setDataFormat(numberFmt);
            CellStyle date = wb.createCellStyle();
            date.setDataFormat(dateFmt);
            date.setAlignment(HorizontalAlignment.LEFT);

            XSSFFont boldFont = wb.createFont();
            boldFont.setBold(true);
            CellStyle totalText = wb.createCellStyle();
            totalText.setFont(boldFont);
            totalText.setBorderTop(BorderStyle.MEDIUM);
            CellStyle totalMoney = wb.createCellStyle();
            totalMoney.cloneStyleFrom(totalText);
            totalMoney.setDataFormat(moneyFmt);
            CellStyle totalNumber = wb.createCellStyle();
            totalNumber.cloneStyleFrom(totalText);
            totalNumber.setDataFormat(numberFmt);

            int r = 0;
            Cell t = sheet.createRow(r++).createCell(0);
            t.setCellValue(req.title());
            t.setCellStyle(titleStyle);
            Cell sub = sheet.createRow(r++).createCell(0);
            sub.setCellValue((req.subtitle() == null ? "" : req.subtitle() + " · ")
                    + "Generado el " + LocalDateTime.now(Brand.ZONE).format(STAMP));
            sub.setCellStyle(mutedStyle);
            r++;

            int headerRow = r;
            Row hr = sheet.createRow(r++);
            for (int c = 0; c < cols.size(); c++) {
                Cell cell = hr.createCell(c);
                cell.setCellValue(cols.get(c).label());
                cell.setCellStyle(head);
            }

            List<List<Object>> rows = req.rows() == null ? List.of() : req.rows();
            for (List<Object> values : rows) {
                Row row = sheet.createRow(r++);
                for (int c = 0; c < cols.size(); c++) {
                    Object v = c < values.size() ? values.get(c) : null;
                    String kind = cols.get(c).kind();
                    Cell cell = row.createCell(c);
                    write(cell, v, kind);
                    cell.setCellStyle(switch (kind) {
                        case "money" -> money;
                        case "number" -> number;
                        case "date" -> date;
                        default -> text;
                    });
                }
            }

            if (req.totals() != null && !req.totals().isEmpty()) {
                Row row = sheet.createRow(r++);
                for (int c = 0; c < cols.size(); c++) {
                    Object v = c < req.totals().size() ? req.totals().get(c) : null;
                    String kind = cols.get(c).kind();
                    Cell cell = row.createCell(c);
                    write(cell, v, kind);
                    cell.setCellStyle(switch (kind) {
                        case "money" -> totalMoney;
                        case "number" -> totalNumber;
                        default -> totalText;
                    });
                }
            }

            if (!rows.isEmpty()) {
                sheet.setAutoFilter(new CellRangeAddress(headerRow, headerRow + rows.size(), 0, cols.size() - 1));
            }
            sheet.createFreezePane(0, headerRow + 1);
            for (int c = 0; c < cols.size(); c++) {
                sheet.autoSizeColumn(c);
                int w = Math.min(Math.max(sheet.getColumnWidth(c) + 768, 10 * 256), 60 * 256);
                sheet.setColumnWidth(c, w);
            }
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void write(Cell cell, Object v, String kind) {
        if (v == null) {
            return;
        }
        if (("money".equals(kind) || "number".equals(kind)) && toNumber(v) != null) {
            cell.setCellValue(toNumber(v).doubleValue());
        } else if ("date".equals(kind) && v instanceof String s && s.length() >= 10) {
            try {
                cell.setCellValue(LocalDate.parse(s.substring(0, 10)));
            } catch (RuntimeException e) {
                cell.setCellValue(s);
            }
        } else {
            cell.setCellValue(String.valueOf(v));
        }
    }

    private static BigDecimal toNumber(Object v) {
        if (v instanceof Number n) {
            return new BigDecimal(n.toString());
        }
        try {
            return new BigDecimal(String.valueOf(v));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String safeSheetName(String title) {
        String s = title.replaceAll("[\\\\/?*\\[\\]:]", " ").trim();
        return s.isEmpty() ? "Datos" : s.substring(0, Math.min(31, s.length()));
    }

    // ---------------------------------------------------------------- PDF

    public byte[] pdf(ExportRequest req) {
        List<ExportColumn> cols = req.columns();
        Rectangle size = cols.size() > 5 ? PageSize.LETTER.rotate() : PageSize.LETTER;
        Document doc = new Document(size, 36, 36, 36, 40);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PdfWriter writer = PdfWriter.getInstance(doc, out);
        writer.setPageEvent(new PdfFooter(req.title()));
        doc.open();

        PdfPTable header = new PdfPTable(new float[]{1, 1});
        header.setWidthPercentage(100);
        Image logo = Brand.logo(30);
        PdfPCell logoCell = logo == null ? new PdfPCell(new Phrase("SurtiVentas", Brand.font(16, Font.BOLD, Brand.NAVY)))
                : new PdfPCell(logo, false);
        logoCell.setBorder(Rectangle.NO_BORDER);
        header.addCell(logoCell);
        Paragraph titleP = new Paragraph(req.title(), Brand.font(17, Font.BOLD, Brand.NAVY));
        titleP.setAlignment(Element.ALIGN_RIGHT);
        Paragraph subP = new Paragraph((req.subtitle() == null ? "" : req.subtitle() + "\n")
                + "Generado el " + LocalDateTime.now(Brand.ZONE).format(STAMP), Brand.font(8.5f, Font.NORMAL, Brand.MUTED));
        subP.setAlignment(Element.ALIGN_RIGHT);
        PdfPCell titleCell = new PdfPCell();
        titleCell.addElement(titleP);
        titleCell.addElement(subP);
        titleCell.setBorder(Rectangle.NO_BORDER);
        header.addCell(titleCell);
        doc.add(header);
        doc.add(PdfBits.bar(doc.getPageSize().getWidth() - 72));

        PdfPTable table = new PdfPTable(cols.size());
        table.setWidthPercentage(100);
        table.setHeaderRows(1);
        table.setSpacingBefore(10);
        float[] widths = new float[cols.size()];
        for (int c = 0; c < cols.size(); c++) {
            widths[c] = "text".equals(cols.get(c).kind()) ? 2f : 1.2f;
        }
        table.setWidths(widths);
        Font headFont = Brand.font(7.5f, Font.BOLD, Brand.MUTED);
        for (ExportColumn col : cols) {
            PdfPCell cell = new PdfPCell(new Phrase(col.label().toUpperCase(), headFont));
            cell.setBackgroundColor(Brand.HEAD_BG);
            cell.setBorder(Rectangle.NO_BORDER);
            cell.setPadding(6);
            cell.setHorizontalAlignment(isNumeric(col) ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
            table.addCell(cell);
        }
        Font body = Brand.font(8.5f, Font.NORMAL, Brand.INK);
        List<List<Object>> rows = req.rows() == null ? List.of() : req.rows();
        for (List<Object> values : rows) {
            for (int c = 0; c < cols.size(); c++) {
                Object v = c < values.size() ? values.get(c) : null;
                table.addCell(bodyCell(format(v, cols.get(c)), cols.get(c), body, false));
            }
        }
        if (req.totals() != null && !req.totals().isEmpty()) {
            Font bold = Brand.font(9, Font.BOLD, Brand.INK);
            for (int c = 0; c < cols.size(); c++) {
                Object v = c < req.totals().size() ? req.totals().get(c) : null;
                table.addCell(bodyCell(format(v, cols.get(c)), cols.get(c), bold, true));
            }
        }
        doc.add(table);
        if (rows.isEmpty()) {
            doc.add(new Paragraph("No hay datos con estos filtros.", Brand.font(10, Font.ITALIC, Brand.MUTED)));
        }
        doc.close();
        return out.toByteArray();
    }

    private static PdfPCell bodyCell(String text, ExportColumn col, Font font, boolean total) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setBorder(total ? Rectangle.TOP : Rectangle.BOTTOM);
        cell.setBorderColor(total ? Brand.NAVY : Brand.LINE);
        cell.setBorderWidth(total ? 1.2f : 0.6f);
        cell.setPadding(5);
        cell.setHorizontalAlignment(isNumeric(col) ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
        return cell;
    }

    private static boolean isNumeric(ExportColumn col) {
        return "money".equals(col.kind()) || "number".equals(col.kind());
    }

    private static String format(Object v, ExportColumn col) {
        if (v == null) {
            return "";
        }
        return switch (col.kind()) {
            case "money" -> {
                BigDecimal n = toNumber(v);
                yield n == null ? String.valueOf(v) : Brand.money(n);
            }
            case "number" -> {
                BigDecimal n = toNumber(v);
                yield n == null ? String.valueOf(v) : n.stripTrailingZeros().toPlainString();
            }
            case "date" -> {
                String s = String.valueOf(v);
                try {
                    yield Brand.date(LocalDate.parse(s.substring(0, 10)));
                } catch (RuntimeException e) {
                    yield s;
                }
            }
            default -> String.valueOf(v);
        };
    }
}

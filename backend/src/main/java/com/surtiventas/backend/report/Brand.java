package com.surtiventas.backend.report;

import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Image;

import java.awt.Color;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** SurtiVentas look for generated PDFs: colours, fonts, logo, money and date formats. */
public final class Brand {

    public static final Color NAVY = new Color(0x14, 0x30, 0x4f);
    public static final Color AMBER = new Color(0xe8, 0x9b, 0x2e);
    public static final Color INK = new Color(0x1c, 0x27, 0x33);
    public static final Color MUTED = new Color(0x87, 0x94, 0xa3);
    public static final Color LINE = new Color(0xe2, 0xe7, 0xed);
    public static final Color HEAD_BG = new Color(0xf5, 0xf6, 0xf8);
    public static final Color DANGER = new Color(0xc4, 0x48, 0x3a);
    public static final Color SUCCESS = new Color(0x2f, 0x9e, 0x68);
    public static final ZoneId ZONE = ZoneId.of("America/Bogota");

    private static final Locale ES_CO = Locale.forLanguageTag("es-CO");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM yyyy", ES_CO);

    private Brand() {
    }

    public static Font font(float size, int style, Color color) {
        return FontFactory.getFont(FontFactory.HELVETICA, "Cp1252", false, size, style, color);
    }

    public static String money(BigDecimal value) {
        if (value == null) {
            return "";
        }
        DecimalFormatSymbols symbols = new DecimalFormatSymbols(ES_CO);
        symbols.setGroupingSeparator('.');
        symbols.setDecimalSeparator(',');
        return "$ " + new DecimalFormat("#,##0", symbols).format(value);
    }

    public static String date(LocalDate date) {
        return date == null ? "—" : DATE.format(date).replace(".", "");
    }

    public static LocalDate today() {
        return LocalDate.now(ZONE);
    }

    /** The horizontal logo, or null if it cannot be loaded (the PDF still renders). */
    public static Image logo(float height) {
        try (InputStream in = Brand.class.getResourceAsStream("/branding/logo-horizontal.png")) {
            if (in == null) {
                return null;
            }
            Image img = Image.getInstance(in.readAllBytes());
            img.scaleToFit(height * 6, height);
            return img;
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }
}

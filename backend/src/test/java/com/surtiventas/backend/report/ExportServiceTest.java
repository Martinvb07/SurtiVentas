package com.surtiventas.backend.report;

import com.surtiventas.backend.report.dto.ExportColumn;
import com.surtiventas.backend.report.dto.ExportRequest;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ExportServiceTest {

    private final ExportService service = new ExportService();

    private ExportRequest request() {
        return new ExportRequest("Pedidos", "Estado: Pagado",
                List.of(new ExportColumn("Pedido", null), new ExportColumn("Total", "money"), new ExportColumn("Fecha", "date")),
                List.of(List.of("PED-1", 118800, "2026-12-05T14:00:00Z"), List.of("PED-2", 338400.5, "2026-12-04")),
                List.of("Total", 457200.5, ""));
    }

    @Test
    void excelHasTitleHeaderRowsAndNumericMoney() throws Exception {
        byte[] data = service.xlsx(request());
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(data))) {
            Sheet s = wb.getSheetAt(0);
            assertThat(s.getRow(0).getCell(0).getStringCellValue()).isEqualTo("Pedidos");
            assertThat(s.getRow(3).getCell(1).getStringCellValue()).isEqualTo("Total");
            assertThat(s.getRow(4).getCell(1).getNumericCellValue()).isEqualTo(118800d);
            assertThat(s.getRow(6).getCell(1).getNumericCellValue()).isEqualTo(457200.5d);
        }
    }

    @Test
    void pdfIsAValidDocument() {
        byte[] data = service.pdf(request());
        assertThat(new String(data, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
        assertThat(data.length).isGreaterThan(1000);
    }
}

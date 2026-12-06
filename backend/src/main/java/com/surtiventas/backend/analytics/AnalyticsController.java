package com.surtiventas.backend.analytics;

import com.surtiventas.backend.analytics.dto.ComparisonReport;
import com.surtiventas.backend.analytics.dto.DailySummary;
import com.surtiventas.backend.analytics.dto.InactiveCustomer;
import com.surtiventas.backend.analytics.dto.ProfitabilityReport;
import com.surtiventas.backend.analytics.dto.RankingRow;
import com.surtiventas.backend.security.CustomUserDetails;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/analytics")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
public class AnalyticsController {

    private final AnalyticsService analyticsService;
    private final DailySummaryJob dailySummaryJob;

    @GetMapping("/profitability")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public ResponseEntity<ProfitabilityReport> profitability(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "product") String groupBy) {
        return ResponseEntity.ok(analyticsService.profitability(from, to, groupBy));
    }

    @GetMapping("/comparison")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public ResponseEntity<ComparisonReport> comparison(@RequestParam(defaultValue = "month") String period) {
        return ResponseEntity.ok(analyticsService.comparison(period, null));
    }

    @GetMapping("/inactive-customers")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR')")
    public ResponseEntity<List<InactiveCustomer>> inactive(@RequestParam(defaultValue = "30") int days,
                                                           @AuthenticationPrincipal CustomUserDetails actor) {
        return ResponseEntity.ok(analyticsService.inactiveCustomers(Math.max(days, 1), actor));
    }

    @GetMapping("/ranking")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR')")
    public ResponseEntity<List<RankingRow>> ranking(@RequestParam(required = false) String month,
                                                    @AuthenticationPrincipal CustomUserDetails actor) {
        return ResponseEntity.ok(analyticsService.ranking(month, actor));
    }

    @GetMapping("/daily-summary")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public ResponseEntity<DailySummary> daily(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(analyticsService.dailySummary(date));
    }

    /** Sends today's summary by email to the administrators right now. */
    @PostMapping("/daily-summary/send")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public ResponseEntity<Map<String, Object>> sendDaily() {
        int sent = dailySummaryJob.emailAdmins(analyticsService.dailySummary(null));
        return ResponseEntity.ok(Map.of("emailed", sent, "emailEnabled", dailySummaryJob.emailEnabled()));
    }
}

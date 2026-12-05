package com.surtiventas.backend.collection.dto;

import java.time.LocalDate;
import java.util.List;

public record AgingReport(LocalDate asOf, AgingBuckets totals, int customersWithDebt, int overdueCustomers,
                          List<AgingCustomer> customers) {
}

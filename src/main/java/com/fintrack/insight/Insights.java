package com.fintrack.insight;

import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record Insights(List<Alert> alerts, List<MonthlyPayment> monthlyPayments) {

    public enum AlertType { DOUBLE_CHARGE, PRICE_RISE, UNUSUAL_AMOUNT, NEW_AND_LARGE }

    @Schema(description = "A payment worth a second look. It is a hint, not proof of a mistake.")
    public record Alert(
            AlertType type,
            Long transactionId,
            String merchant,
            LocalDate date,
            BigDecimal amount,
            @Schema(description = "The earlier price, the usual amount, or the same amount for a double charge") BigDecimal comparedWith) {
    }

    @Schema(description = "Something paid every month at a steady price")
    public record MonthlyPayment(String merchant, BigDecimal amount, BigDecimal perYear, LocalDate lastPaid, int timesPaid) {
    }
}

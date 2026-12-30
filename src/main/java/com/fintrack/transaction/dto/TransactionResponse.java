package com.fintrack.transaction.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fintrack.transaction.TransactionType;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Schema(description = "Transaction details response")
public class TransactionResponse {
    @Schema(description = "Unique ID", example = "101")
    private Long id;
    @Schema(description = "Transaction amount", example = "49.99")
    private BigDecimal amount;
    @Schema(description = "Income or Expense", example = "EXPENSE")
    private TransactionType type;
    @Schema(description = "Category name", example = "Food")
    private String category;
    @Schema(description = "Optional description", example = "Lunch at cafe")
    private String description;
    @Schema(description = "Who was paid", example = "Corner Cafe")
    private String merchant;
    @Schema(description = "Day of the payment", example = "2026-12-30")
    private LocalDate date;
    private boolean isFlagged;
    @Schema(description = "Creation timestamp", example = "2026-03-18T22:00:00Z")
    private LocalDateTime createdAt;

    // Without the explicit name, Jackson drops the "is" and clients never see the documented field.
    @JsonProperty("isFlagged")
    @Schema(description = "Whether the transaction is flagged for fraud", example = "false")
    public boolean isFlagged() {
        return isFlagged;
    }
}

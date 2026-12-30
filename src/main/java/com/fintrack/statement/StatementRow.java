package com.fintrack.statement;

import com.fintrack.transaction.TransactionType;

import java.math.BigDecimal;
import java.time.LocalDate;

record StatementRow(LocalDate date, String description, BigDecimal amount, TransactionType type) {
}

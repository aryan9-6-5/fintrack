package com.fintrack.insight;

import java.math.BigDecimal;
import java.time.LocalDate;

record Payment(Long id, LocalDate date, String merchant, String category, BigDecimal amount) {
}

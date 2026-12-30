package com.fintrack.statement;

import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(description = "What happened to each row of an uploaded statement")
public record ImportResult(
        @Schema(description = "Rows saved") int imported,
        @Schema(description = "Rows already stored by an earlier upload") int alreadyThere,
        @Schema(description = "Rows that could not be read") int skipped,
        @Schema(description = "The first unreadable rows, counted without blank lines") List<Long> skippedRows) {
}

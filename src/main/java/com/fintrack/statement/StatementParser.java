package com.fintrack.statement;

import com.fintrack.common.exception.BadStatementException;
import com.fintrack.transaction.TransactionType;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

/**
 * Reads the text statements banks let people download. They agree on very little: some put address lines above the
 * table, some have one amount column and some have two, and separators differ. Dates are read day first.
 */
@Component
class StatementParser {

    static final int MAX_BYTES = 1_000_000;
    static final int MAX_ROWS = 5_000;
    private static final int HEADER_SEARCH = 40;

    private static final List<DateTimeFormatter> DATES = Stream.of(
                    "d/M/uuuu", "d-M-uuuu", "d.M.uuuu", "uuuu-M-d", "uuuu/M/d", "d/M/uu", "d-M-uu",
                    "d MMM uuuu", "d-MMM-uuuu", "d/MMM/uuuu", "d MMM uu", "d-MMM-uu")
            .map(p -> new DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern(p)
                    .toFormatter(Locale.ENGLISH).withResolverStyle(ResolverStyle.STRICT))
            .toList();

    record Parsed(List<StatementRow> rows, List<Long> skippedRows) {
    }

    private record Columns(int date, int description, int amount, int debit, int credit, int type) {
        boolean usable() {
            return date >= 0 && description >= 0 && (amount >= 0 || debit >= 0);
        }
    }

    Parsed parse(byte[] file) {
        if (file == null || file.length == 0) {
            throw new BadStatementException("The file is empty.");
        }
        if (file.length > MAX_BYTES) {
            throw new BadStatementException("The file is too large. The limit is 1 MB.");
        }
        String text = new String(file, StandardCharsets.UTF_8);
        if (text.startsWith("\uFEFF")) {
            text = text.substring(1);
        }
        if (text.indexOf('\0') >= 0 || text.startsWith("%PDF") || text.startsWith("PK")) {
            throw new BadStatementException("This is not a CSV file. Download the statement as CSV and try again.");
        }
        for (char separator : new char[]{',', '\t', ';', '|'}) {
            List<CSVRecord> records = split(text, separator);
            for (int i = 0; i < Math.min(records.size(), HEADER_SEARCH); i++) {
                Columns columns = columns(records.get(i));
                if (columns.usable()) {
                    return rows(records.subList(i + 1, records.size()), columns);
                }
            }
        }
        throw new BadStatementException("Could not find the table. It needs columns for the date, the description and the amount.");
    }

    private List<CSVRecord> split(String text, char separator) {
        CSVFormat format = CSVFormat.DEFAULT.builder().setDelimiter(separator).setIgnoreEmptyLines(true).setTrim(true).build();
        try (CSVParser parser = CSVParser.parse(text, format)) {
            return parser.getRecords();
        } catch (IOException | UncheckedIOException | IllegalStateException e) {
            return List.of(); // not this separator
        }
    }

    private Columns columns(CSVRecord header) {
        int date = -1, description = -1, amount = -1, debit = -1, credit = -1, type = -1;
        for (int i = 0; i < header.size(); i++) {
            String name = header.get(i).toLowerCase(Locale.ROOT);
            boolean out = name.matches(".*\\b(debit|withdrawals?|dr|paid out)\\b.*");
            boolean in = name.matches(".*\\b(credit|deposits?|cr|paid in)\\b.*");
            if (name.contains("balance")) {
                continue;
            }
            if ((out && in) || name.equals("type") || name.equals("transaction type")) {
                type = i;
            } else if (out && debit < 0) {
                debit = i;
            } else if (in && credit < 0) {
                credit = i;
            } else if (name.contains("date") && (date < 0)) {
                date = i;
            } else if (name.matches(".*(narration|description|particulars|details|remarks|merchant).*") && description < 0) {
                description = i;
            } else if (name.contains("amount") && amount < 0) {
                amount = i;
            }
        }
        return new Columns(date, description, amount, debit, credit, type);
    }

    private Parsed rows(List<CSVRecord> records, Columns c) {
        if (records.size() > MAX_ROWS) {
            throw new BadStatementException("The statement has more than " + MAX_ROWS + " rows. Upload a shorter period.");
        }
        // Without a debit or credit mark, a minus sign means money out. If nothing is negative, it is a list of spending.
        boolean signed = c.amount >= 0 && records.stream().map(r -> money(cell(r, c.amount))).anyMatch(m -> m != null && m.signum() < 0);
        List<StatementRow> rows = new ArrayList<>();
        List<Long> skipped = new ArrayList<>();
        for (CSVRecord record : records) {
            LocalDate date = date(cell(record, c.date));
            StatementRow row = date == null ? null : row(record, c, date, signed);
            if (row != null) {
                rows.add(row);
            } else if (date != null || looksLikePayment(record, c)) {
                skipped.add(record.getRecordNumber());
            }
        }
        if (rows.isEmpty()) {
            throw new BadStatementException("Found the table, but no payments that could be read.");
        }
        return new Parsed(rows, skipped);
    }

    private StatementRow row(CSVRecord record, Columns c, LocalDate date, boolean signed) {
        String description = cell(record, c.description).replaceAll("\\s+", " ");
        if (description.isEmpty()) {
            return null;
        }
        BigDecimal amount = null;
        TransactionType type = TransactionType.EXPENSE;
        if (c.debit >= 0) {
            amount = money(cell(record, c.debit));
            if (amount == null || amount.signum() == 0) {
                amount = money(cell(record, c.credit));
                type = TransactionType.INCOME;
            }
        }
        if (amount == null && c.amount >= 0) {
            String raw = cell(record, c.amount);
            String mark = (cell(record, c.type) + " " + raw).toLowerCase(Locale.ROOT);
            amount = money(raw);
            if (mark.matches(".*(\\bcredit\\b|\\bcr\\b|\\dcr\\b).*")) {
                type = TransactionType.INCOME;
            } else if (mark.matches(".*(\\bdebit\\b|\\bdr\\b|\\ddr\\b).*")) {
                type = TransactionType.EXPENSE;
            } else {
                type = signed && amount != null && amount.signum() > 0 ? TransactionType.INCOME : TransactionType.EXPENSE;
            }
        }
        if (amount == null || amount.signum() == 0 || amount.precision() - amount.scale() > 15) {
            return null;
        }
        return new StatementRow(date, description.substring(0, Math.min(description.length(), 255)), amount.abs(), type);
    }

    /** Footers such as "Statement summary" are not payments and need no warning. */
    private boolean looksLikePayment(CSVRecord record, Columns c) {
        return !cell(record, c.date).isEmpty() && !cell(record, c.description).isEmpty()
                && (money(cell(record, c.amount)) != null || money(cell(record, c.debit)) != null || money(cell(record, c.credit)) != null);
    }

    private String cell(CSVRecord record, int index) {
        return index >= 0 && index < record.size() ? record.get(index).trim() : "";
    }

    static LocalDate date(String raw) {
        String value = raw.replaceFirst("[T\\s]+\\d{1,2}:\\d{2}.*$", "").trim();
        for (DateTimeFormatter format : DATES) {
            try {
                return LocalDate.parse(value, format);
            } catch (DateTimeParseException e) {
                // try the next one
            }
        }
        return null;
    }

    static BigDecimal money(String raw) {
        String value = raw.replaceAll("(?i)₹|\\brs\\.?|\\binr\\b|[,\\s]|(dr|cr)\\.?$", "");
        boolean negative = value.startsWith("-") || value.endsWith("-") || (value.startsWith("(") && value.endsWith(")"));
        value = value.replaceAll("[-+()]", "");
        if (!value.matches("\\d{1,18}(\\.\\d+)?|\\.\\d+")) {
            return null;
        }
        BigDecimal amount = new BigDecimal(value).setScale(2, RoundingMode.HALF_UP);
        return negative ? amount.negate() : amount;
    }
}

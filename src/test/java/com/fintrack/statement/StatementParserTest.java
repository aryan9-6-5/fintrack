package com.fintrack.statement;

import com.fintrack.common.exception.BadStatementException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

import static com.fintrack.transaction.TransactionType.EXPENSE;
import static com.fintrack.transaction.TransactionType.INCOME;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class StatementParserTest {

    private final StatementParser parser = new StatementParser();

    private StatementParser.Parsed parse(String text) {
        return parser.parse(text.getBytes(StandardCharsets.UTF_8));
    }

    private StatementRow row(String date, String text, String amount, com.fintrack.transaction.TransactionType type) {
        return new StatementRow(LocalDate.parse(date), text, new BigDecimal(amount), type);
    }

    @Test
    @DisplayName("Two amount columns, lines above the table and a footer")
    void twoColumns() {
        assertThat(parse("""
                Example Bank
                Account holder,Somebody

                Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance
                01/02/26,"CAFE, CORNER","1,234.50",,"9,000.00"
                02/02/26,Salary,0.00,"50,000.00","59,000.00"
                End of statement,,,,
                """)).isEqualTo(new StatementParser.Parsed(java.util.List.of(
                row("2026-02-01", "CAFE, CORNER", "1234.50", EXPENSE),
                row("2026-02-02", "Salary", "50000.00", INCOME)), java.util.List.of()));
    }

    @Test
    @DisplayName("One amount column with a debit or credit mark")
    void markedAmounts() {
        assertThat(parse("Txn Date;Description;Amount;Dr / Cr\n2026-03-04;Tea;10;DR\n2026-03-05;Refund;5;CR\n").rows())
                .containsExactly(row("2026-03-04", "Tea", "10.00", EXPENSE), row("2026-03-05", "Refund", "5.00", INCOME));
        assertThat(parse("Date\tDetails\tAmount\n4 Mar 2026\tTea\t₹10.00 Dr\n5 Mar 2026\tRefund\t5.00 Cr\n").rows())
                .extracting(StatementRow::type).containsExactly(EXPENSE, INCOME);
    }

    @Test
    @DisplayName("One amount column with minus signs, or none at all")
    void signedAmounts() {
        assertThat(parse("Date,Description,Amount\n04-03-2026,Tea,-10\n05-03-2026,Refund,5\n").rows())
                .extracting(StatementRow::type).containsExactly(EXPENSE, INCOME);
        assertThat(parse("Date,Description,Amount\n04-03-2026,Tea,10\n05-03-2026,Cake,5\n").rows())
                .extracting(StatementRow::type).containsExactly(EXPENSE, EXPENSE);
    }

    @Test
    @DisplayName("Unreadable payments are counted, not dropped quietly")
    void reportsSkipped() {
        assertThat(parse("Date,Description,Amount\n04-03-2026,Tea,10\n31-02-2026,Impossible day,5\n05-03-2026,No amount,\n").skippedRows()).hasSize(2);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "%PDF-1.7", "PK\u0003\u0004", "hello", "a,b,c\n1,2,3", "Date,Description,Amount\n"})
    @DisplayName("Files that are not statements get a clear message")
    void refusesOthers(String text) {
        assertThatThrownBy(() -> parse(text)).isInstanceOf(BadStatementException.class);
    }

    @Test
    @DisplayName("Size and row limits")
    void limits() {
        assertThatThrownBy(() -> parser.parse(new byte[StatementParser.MAX_BYTES + 1])).isInstanceOf(BadStatementException.class);
        assertThatThrownBy(() -> parse("Date,Description,Amount\n" + "04-03-2026,Tea,10\n".repeat(StatementParser.MAX_ROWS + 1)))
                .isInstanceOf(BadStatementException.class);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "UPI-CORNER CAFE-cafe@bank-4098123|Corner Cafe|Food",
            "UPI/DR/409812345678/City Metro/bank/metro@bank|City Metro|Travel",
            "POS 4160XXXXXXXX1234 URBAN BAZAAR|Urban Bazaar|Shopping",
            "ACH D-STREAMLY STREAMING-998877|Streamly Streaming|Entertainment",
            "ATW-4160XXXXXXXX1234-S1AB1234-HYDERABAD|Cash withdrawal|Cash",
            "UPI/409812345678/Payment from Ph/cornercafe@bank/Some Bank|Cornercafe|Other",
            "UPI-PAYTM-paytmqr2810050501@paytm-1234-UPI|paytmqr2810050501@paytm|Other",
            "TO TRANSFER-UPI/DR/409812345678/CITY MET/BANK/citymetro@bank/Paym--|City Met|Travel",
            "URBAN BAZAAR HYDERABAD IN|Urban Bazaar|Shopping",
            "Tea|Tea|Other"})
    @DisplayName("Bank text becomes a name and a category")
    void names(String text, String merchant, String category) {
        assertThat(PaymentText.merchant(text)).isEqualTo(merchant);
        assertThat(PaymentText.category(text)).isEqualTo(category);
    }

    @Test
    @DisplayName("A second Dr / Cr column belongs to the balance")
    void twoMarkColumns() {
        assertThat(parse("Date,Description,Amount,Dr / Cr,Balance,Dr / Cr\n04-03-2026,Tea,10,DR,90,CR\n").rows())
                .extracting(StatementRow::type).containsExactly(EXPENSE);
    }

    @Test
    @DisplayName("Values wrapped for Excel, stray quotes, balance lines and minus signs in the wrong column")
    void oddRows() {
        assertThat(parse("Date,Narration,Debit,Credit\n=\"01/08/2026\",=\"CAFE\",=\"1,250.00\",=\"\"\n").rows())
                .containsExactly(row("2026-08-01", "CAFE", "1250.00", EXPENSE));
        StatementParser.Parsed parsed = parse("Date,Narration,Debit,Credit\n01/08/2026,Opening balance,,\n02/08/2026,5\" PIPE,250,\n03/08/2026,Shop,-20,\n");
        assertThat(parsed.skippedRows()).isEmpty();
        assertThat(parsed.rows()).extracting(StatementRow::type).containsExactly(EXPENSE, INCOME);
    }

    @Test
    @DisplayName("Month first dates are used only when day first cannot be right")
    void monthFirst() {
        assertThat(parse("Date,Description,Amount\n12/28/2026,Tea,1\n01/05/2026,Tea,1\n").rows())
                .extracting(StatementRow::date).containsExactly(LocalDate.of(2026, 12, 28), LocalDate.of(2026, 1, 5));
        assertThat(parse("Date,Description,Amount\n01/05/2026,Tea,1\n").rows())
                .extracting(StatementRow::date).containsExactly(LocalDate.of(2026, 5, 1));
    }

    @Test
    @DisplayName("Excel's Unicode text and Windows text")
    void encodings() {
        String text = "Date\tDescription\tAmount\n04-03-2026\tCaf\u00e9\t10\n";
        for (byte[] file : new byte[][]{("\uFEFF" + text).getBytes(StandardCharsets.UTF_16LE), text.getBytes(java.nio.charset.Charset.forName("windows-1252"))}) {
            assertThat(parser.parse(file).rows()).extracting(StatementRow::description).containsExactly("Caf\u00e9");
        }
    }

    @Test
    @DisplayName("A row that lost or gained a column is reported, so a balance never becomes a payment")
    void shiftedRows() {
        StatementParser.Parsed parsed = parse("""
                Date,Narration,Debit,Credit,Balance
                01/08/2026,Cafe,100,,9900
                02/08/2026,Lost a comma,,9800
                03/08/2026,Extra, comma,100,,9700
                04/08/2026,Cafe,100,,9600,
                """);
        assertThat(parsed.rows()).extracting(StatementRow::amount).containsOnly(new BigDecimal("100.00")).hasSize(2);
        assertThat(parsed.skippedRows()).containsExactly(3L, 4L);
    }
}

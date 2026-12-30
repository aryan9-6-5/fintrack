package com.fintrack.insight;

import com.fintrack.insight.Insights.Alert;
import com.fintrack.insight.Insights.AlertType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class InsightFinderTest {

    private static final LocalDate START = LocalDate.of(2026, 1, 5);
    private final List<Payment> payments = new ArrayList<>();
    private final List<Payment> refunds = new ArrayList<>();

    private void pay(int day, String merchant, String category, String amount) {
        payments.add(new Payment((long) payments.size() + 1, START.plusDays(day), merchant, category, new BigDecimal(amount)));
    }

    private Insights find() {
        return new InsightFinder().find(payments, refunds);
    }

    @Test
    @DisplayName("No payments, no insights")
    void empty() {
        assertThat(find()).isEqualTo(new Insights(List.of(), List.of()));
    }

    @Test
    @DisplayName("The same charge twice is reported once, on the second payment")
    void doubleCharge() {
        pay(0, "Bazaar", "Shopping", "1249");
        pay(1, "BAZAAR", "Shopping", "1249");
        pay(5, "Bazaar", "Shopping", "800");
        assertThat(find().alerts()).singleElement().satisfies(a -> {
            assertThat(a.type()).isEqualTo(AlertType.DOUBLE_CHARGE);
            assertThat(a.transactionId()).isEqualTo(2);
        });
    }

    @Test
    @DisplayName("Two metro rides every day are a habit, not double charges")
    void habit() {
        for (int day = 0; day < 10; day++) {
            pay(day, "Metro", "Travel", "45");
            pay(day, "Metro", "Travel", "45");
        }
        assertThat(find().alerts()).isEmpty();
    }

    @Test
    @DisplayName("A subscription that costs more is reported with both prices")
    void priceRise() {
        for (int i = 0; i < 5; i++) {
            pay(i * 30, "Streamly", "Entertainment", i < 3 ? "499" : "649");
        }
        Insights found = find();
        assertThat(found.alerts()).containsExactly(new Alert(AlertType.PRICE_RISE, 4L, "Streamly", START.plusDays(90), new BigDecimal("649"), new BigDecimal("499")));
        assertThat(found.monthlyPayments()).singleElement().satisfies(m -> {
            assertThat(m.perYear()).isEqualByComparingTo("7788");
            assertThat(m.timesPaid()).isEqualTo(5);
        });
    }

    @Test
    @DisplayName("Rent is monthly and never unusual; a stopped subscription is not listed")
    void rentAndStopped() {
        for (int i = 0; i < 6; i++) {
            pay(i * 30, "Homes", "Rent", "14000");
            if (i < 3) pay(i * 30, "Old Gym", "Health", "999");
            for (int k = 1; k < 6; k++) pay(i * 30 + k * 3, "Cafe", "Food", "200");
        }
        Insights found = find();
        assertThat(found.alerts()).isEmpty();
        assertThat(found.monthlyPayments()).extracting(Insights.MonthlyPayment::merchant).containsExactly("Homes");
    }

    @Test
    @DisplayName("A bill that changes every month is not a subscription with price rises")
    void variableBill() {
        String[] bills = {"800", "1100", "950", "1300"};
        for (int i = 0; i < bills.length; i++) pay(i * 30, "Power", "Bills", bills[i]);
        assertThat(find()).isEqualTo(new Insights(List.of(), List.of()));
    }

    @Test
    @DisplayName("An amount is compared with the same place")
    void unusualForMerchant() {
        for (int i = 0; i < 6; i++) pay(i * 2, "Cafe", "Food", "250");
        pay(20, "Cafe", "Food", "2890");
        assertThat(find().alerts()).containsExactly(new Alert(AlertType.UNUSUAL_AMOUNT, 7L, "Cafe", START.plusDays(20), new BigDecimal("2890"), new BigDecimal("250")));
    }

    @Test
    @DisplayName("A new place is compared with its category")
    void unusualForCategory() {
        for (int i = 0; i < 6; i++) pay(i * 2, "Cafe", "Food", "250");
        pay(20, "Palace", "Food", "5000");
        assertThat(find().alerts()).extracting(Alert::merchant).containsExactly("Palace");
    }

    @Test
    @DisplayName("A first payment far above everything else is reported")
    void newAndLarge() {
        for (int i = 0; i < 25; i++) pay(i * 2, "Cafe", "Food", "" + (200 + i));
        pay(60, "Gadgets", "Other", "38990");
        assertThat(find().alerts()).extracting(Alert::type).containsExactly(AlertType.NEW_AND_LARGE);
    }

    @Test
    @DisplayName("A daily breakfast at one price is a habit, but a different amount taken twice there is not")
    void dailyPrice() {
        for (int day = 0; day < 20; day++) pay(day, "Tiffins", "Food", "60");
        pay(21, "Tiffins", "Food", "410");
        pay(21, "Tiffins", "Food", "410");
        assertThat(find().alerts()).extracting(Alert::transactionId).contains(22L).doesNotContain(2L);
    }

    @Test
    @DisplayName("A charge that was given back is not reported")
    void refunded() {
        pay(0, "Bazaar", "Shopping", "1249");
        pay(0, "Bazaar", "Shopping", "1249");
        refunds.add(new Payment(99L, START.plusDays(4), "Bazaar", "Income", new BigDecimal("1249.00")));
        assertThat(find().alerts()).isEmpty();
    }

    @Test
    @DisplayName("A subscription taken twice in one month is a double charge and still a monthly payment")
    void doubledSubscription() {
        for (int day : new int[]{0, 30, 60, 60, 90}) pay(day, "Streamly", "Entertainment", "499");
        Insights found = find();
        assertThat(found.alerts()).extracting(Alert::type).containsExactly(AlertType.DOUBLE_CHARGE);
        assertThat(found.monthlyPayments()).hasSize(1);
    }

    @Test
    @DisplayName("Cash, flights after metro rides, and the first rent of a statement are not alerts")
    void fineThings() {
        for (int i = 0; i < 25; i++) pay(i * 3, "Metro", "Travel", "" + (30 + i));
        pay(2, "Homes", "Rent", "14000");
        pay(70, "Cash withdrawal", "Cash", "10000");
        pay(70, "Cash withdrawal", "Cash", "10000");
        assertThat(find().alerts()).isEmpty();
    }
}

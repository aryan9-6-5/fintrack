package com.fintrack.insight;

import com.fintrack.insight.Insights.Alert;
import com.fintrack.insight.Insights.AlertType;
import com.fintrack.insight.Insights.MonthlyPayment;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

/** Finds payments worth a second look. Pure rules, no database, so each one can be explained and tested. */
@Component
class InsightFinder {

    private static final BigDecimal UNUSUAL = BigDecimal.valueOf(3);
    private static final BigDecimal STEADY = new BigDecimal("0.02");
    private static final int MIN_AT_MERCHANT = 3;
    private static final int MIN_IN_CATEGORY = 5;
    private static final int MIN_FOR_NEW = 20;
    private static final int REPEATS_THAT_ARE_A_HABIT = 3;
    private static final int MONTH_MIN = 25;
    private static final int MONTH_MAX = 36;

    Insights find(Collection<Payment> all) {
        List<Payment> payments = all.stream().sorted(Comparator.comparing(Payment::date).thenComparing(Payment::id)).toList();
        if (payments.isEmpty()) {
            return new Insights(List.of(), List.of());
        }
        LocalDate end = payments.get(payments.size() - 1).date();
        Map<String, List<Payment>> byMerchant = payments.stream().collect(Collectors.groupingBy(p -> p.merchant().toLowerCase(Locale.ROOT)));
        Map<String, List<Payment>> byCategory = payments.stream().collect(Collectors.groupingBy(Payment::category));

        List<Alert> alerts = new ArrayList<>();
        List<MonthlyPayment> monthly = new ArrayList<>();
        for (List<Payment> group : byMerchant.values()) {
            alerts.addAll(doubleCharges(group));
            if (isMonthly(group)) {
                Payment last = group.get(group.size() - 1);
                if (ChronoUnit.DAYS.between(last.date(), end) <= MONTH_MAX) {
                    monthly.add(new MonthlyPayment(last.merchant(), last.amount(), last.amount().multiply(BigDecimal.valueOf(12)), last.date(), group.size()));
                }
                priceRise(group, alerts);
                continue; // rent is large every month, and that is normal
            }
            for (Payment p : group) {
                unusual(p, group, byCategory.get(p.category()), payments, alerts);
            }
        }
        alerts.sort(Comparator.comparing(Alert::date).reversed().thenComparing(Alert::transactionId));
        monthly.sort(Comparator.comparing(MonthlyPayment::amount).reversed().thenComparing(MonthlyPayment::merchant));
        return new Insights(alerts, monthly);
    }

    /** The same amount to the same place within a day. A daily metro fare also looks like this, so habits are ignored. */
    private List<Alert> doubleCharges(List<Payment> group) {
        List<Alert> found = new ArrayList<>();
        for (int i = 1; i < group.size(); i++) {
            Payment p = group.get(i);
            for (int j = i - 1; j >= 0 && ChronoUnit.DAYS.between(group.get(j).date(), p.date()) <= 1; j--) {
                if (p.amount().compareTo(group.get(j).amount()) == 0) {
                    found.add(new Alert(AlertType.DOUBLE_CHARGE, p.id(), p.merchant(), p.date(), p.amount(), p.amount()));
                    break;
                }
            }
        }
        return found.size() >= REPEATS_THAT_ARE_A_HABIT ? List.of() : found;
    }

    /** At least three payments about a month apart, at one price or with one price change. Electricity varies, so it is not steady. */
    private boolean isMonthly(List<Payment> group) {
        if (group.size() < 3) {
            return false;
        }
        int changes = 0;
        for (int i = 1; i < group.size(); i++) {
            long gap = ChronoUnit.DAYS.between(group.get(i - 1).date(), group.get(i).date());
            if (gap < MONTH_MIN || gap > MONTH_MAX) {
                return false;
            }
            changes += samePrice(group.get(i - 1), group.get(i)) ? 0 : 1;
        }
        return changes <= 1;
    }

    private void priceRise(List<Payment> group, List<Alert> alerts) {
        for (int i = 1; i < group.size(); i++) {
            Payment before = group.get(i - 1), now = group.get(i);
            if (!samePrice(before, now) && now.amount().compareTo(before.amount()) > 0) {
                alerts.add(new Alert(AlertType.PRICE_RISE, now.id(), now.merchant(), now.date(), now.amount(), before.amount()));
            }
        }
    }

    private boolean samePrice(Payment a, Payment b) {
        return a.amount().subtract(b.amount()).abs().compareTo(a.amount().multiply(STEADY)) <= 0;
    }

    /** Compare with the same place first, then the same kind of place, and only then with everything. */
    private void unusual(Payment p, List<Payment> group, List<Payment> category, List<Payment> all, List<Alert> alerts) {
        if (group.size() > MIN_AT_MERCHANT) {
            addIfFarAbove(p, percentile(group, p, 0.5), AlertType.UNUSUAL_AMOUNT, alerts);
        } else if (!p.category().equals("Other") && category.size() > MIN_IN_CATEGORY) {
            addIfFarAbove(p, percentile(category, p, 0.5), AlertType.UNUSUAL_AMOUNT, alerts);
        } else if (group.get(0).equals(p) && all.size() > MIN_FOR_NEW) {
            addIfFarAbove(p, percentile(all, p, 0.9), AlertType.NEW_AND_LARGE, alerts);
        }
    }

    private void addIfFarAbove(Payment p, BigDecimal usual, AlertType type, List<Alert> alerts) {
        if (p.amount().compareTo(usual.multiply(UNUSUAL)) >= 0) {
            alerts.add(new Alert(type, p.id(), p.merchant(), p.date(), p.amount(), usual));
        }
    }

    /** The middle (0.5) or high (0.9) amount of the other payments. One huge payment cannot move it the way it moves an average. */
    private BigDecimal percentile(List<Payment> payments, Payment except, double share) {
        List<BigDecimal> amounts = payments.stream().filter(p -> !p.id().equals(except.id())).map(Payment::amount).sorted().toList();
        int middle = amounts.size() / 2;
        if (share == 0.5 && amounts.size() % 2 == 0) {
            return amounts.get(middle - 1).add(amounts.get(middle)).divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
        }
        return amounts.get((int) Math.min(amounts.size() - 1L, Math.floor(amounts.size() * share)));
    }
}

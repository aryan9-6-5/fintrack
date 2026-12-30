package com.fintrack.insight;

import com.fintrack.insight.Insights.Alert;
import com.fintrack.insight.Insights.AlertType;
import com.fintrack.insight.Insights.MonthlyPayment;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Finds payments worth a second look. Pure rules, no database, so each one can be explained and tested. */
@Component
class InsightFinder {

    private static final BigDecimal UNUSUAL = BigDecimal.valueOf(3);
    private static final BigDecimal STEADY = new BigDecimal("0.02");
    private static final BigDecimal ABOVE_THE_HIGH_ONES = BigDecimal.valueOf(2);
    private static final BigDecimal TOO_SMALL_TO_MATTER = new BigDecimal("0.25");
    private static final int REFUND_DAYS = 10;
    private static final int MIN_AT_MERCHANT = 5;
    private static final int MIN_IN_CATEGORY = 5;
    private static final int MIN_FOR_NEW = 20;
    private static final int REPEATS_BEFORE_A_HABIT = 3;
    /** In the first month of a statement every place is new, rent included. */
    private static final int DAYS_BEFORE_NEW_MEANS_NEW = 30;
    private static final int HABIT_DAYS = 14;
    private static final int MONTH_MIN = 21;
    private static final int MONTH_MAX = 40;
    /** Places in these are alike enough to compare. A flight and a metro ride are both travel, but not alike. */
    private static final Set<String> COMPARABLE = Set.of("Food", "Groceries");

    /** @param moneyIn refunds are matched against spending, so a failed payment that came back is not reported */
    Insights find(Collection<Payment> spending, Collection<Payment> moneyIn) {
        List<Payment> payments = withoutRefunded(spending, moneyIn).stream()
                .filter(p -> !p.category().equals("Cash")) // taking out cash twice is normal, and has no price
                .sorted(Comparator.comparing(Payment::date).thenComparing(Payment::id)).toList();
        if (payments.isEmpty()) {
            return new Insights(List.of(), List.of());
        }
        LocalDate end = payments.get(payments.size() - 1).date();
        Map<String, List<Payment>> byMerchant = payments.stream().collect(Collectors.groupingBy(p -> p.merchant().toLowerCase(Locale.ROOT)));
        Map<String, List<Payment>> byCategory = payments.stream().collect(Collectors.groupingBy(Payment::category));

        Map<List<Payment>, List<BigDecimal>> amounts = new IdentityHashMap<>();
        List<BigDecimal> everything = amounts.computeIfAbsent(payments, InsightFinder::sorted);
        BigDecimal typical = everything.get(everything.size() / 2);

        List<Alert> alerts = new ArrayList<>();
        List<MonthlyPayment> monthly = new ArrayList<>();
        for (List<Payment> all : byMerchant.values()) {
            List<Alert> doubles = doubleCharges(all, typical.multiply(TOO_SMALL_TO_MATTER));
            alerts.addAll(doubles);
            // A subscription taken twice in one month is still a monthly payment.
            Set<Long> extra = doubles.stream().map(Alert::transactionId).collect(Collectors.toSet());
            List<Payment> group = all.stream().filter(p -> !extra.contains(p.id())).toList();
            if (isMonthly(group)) {
                Payment last = group.get(group.size() - 1);
                if (ChronoUnit.DAYS.between(last.date(), end) <= MONTH_MAX) {
                    monthly.add(new MonthlyPayment(last.merchant(), last.amount(), last.amount().multiply(BigDecimal.valueOf(12)), last.date(), group.size()));
                }
                priceRise(group, alerts);
                continue; // rent is large every month, and that is normal
            }
            for (Payment p : group) {
                unusual(p, group, byCategory.get(p.category()), payments, amounts, alerts);
            }
        }
        alerts.sort(Comparator.comparing(Alert::date).reversed().thenComparing(Alert::transactionId));
        monthly.sort(Comparator.comparing(MonthlyPayment::amount).reversed().thenComparing(MonthlyPayment::merchant));
        return new Insights(alerts, monthly);
    }

    private List<Payment> withoutRefunded(Collection<Payment> spending, Collection<Payment> moneyIn) {
        List<Payment> left = new ArrayList<>(spending);
        Map<String, List<Payment>> byKey = spending.stream().collect(Collectors.groupingBy(InsightFinder::refundKey));
        for (Payment in : moneyIn) {
            List<Payment> candidates = byKey.getOrDefault(refundKey(in), List.of());
            candidates.stream()
                    .filter(p -> !p.date().isAfter(in.date()) && ChronoUnit.DAYS.between(p.date(), in.date()) <= REFUND_DAYS)
                    .findFirst()
                    .ifPresent(p -> {
                        candidates.remove(p);
                        left.remove(p);
                    });
        }
        return left;
    }

    private static String refundKey(Payment p) {
        return p.merchant().toLowerCase(Locale.ROOT) + "|" + p.amount().stripTrailingZeros().toPlainString();
    }

    /**
     * The same amount to the same place within a day. A daily breakfast, a metro fare and a second tea look like this
     * too, so a price paid often at that place is a habit, and amounts tiny for this person are ignored.
     */
    private List<Alert> doubleCharges(List<Payment> group, BigDecimal smallest) {
        List<Alert> found = new ArrayList<>();
        group.stream().filter(p -> p.amount().compareTo(smallest) >= 0)
                .collect(Collectors.groupingBy(p -> p.amount().stripTrailingZeros()))
                .values().forEach(same -> {
                    List<Long> gaps = new ArrayList<>();
                    for (int i = 1; i < same.size(); i++) {
                        gaps.add(ChronoUnit.DAYS.between(same.get(i - 1).date(), same.get(i).date()));
                    }
                    List<Long> sorted = gaps.stream().sorted().toList();
                    if (same.size() >= REPEATS_BEFORE_A_HABIT && sorted.get(sorted.size() / 2) <= HABIT_DAYS) {
                        return;
                    }
                    for (int i = 0; i < gaps.size(); i++) {
                        if (gaps.get(i) <= 1) {
                            Payment p = same.get(i + 1);
                            found.add(new Alert(AlertType.DOUBLE_CHARGE, p.id(), p.merchant(), p.date(), p.amount(), p.amount()));
                        }
                    }
                });
        return found;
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
    private void unusual(Payment p, List<Payment> group, List<Payment> category, List<Payment> all,
                         Map<List<Payment>, List<BigDecimal>> amounts, List<Alert> alerts) {
        if (group.size() > MIN_AT_MERCHANT) {
            addIfFarAbove(p, amounts.computeIfAbsent(group, InsightFinder::sorted), alerts);
        } else if (COMPARABLE.contains(p.category()) && category.size() > MIN_IN_CATEGORY) {
            addIfFarAbove(p, amounts.computeIfAbsent(category, InsightFinder::sorted), alerts);
        } else if (group.get(0).equals(p) && all.size() > MIN_FOR_NEW
                && ChronoUnit.DAYS.between(all.get(0).date(), p.date()) >= DAYS_BEFORE_NEW_MEANS_NEW) {
            BigDecimal high = percentile(amounts.get(all), p.amount(), 0.9);
            if (p.amount().compareTo(high.multiply(UNUSUAL)) >= 0) {
                alerts.add(new Alert(AlertType.NEW_AND_LARGE, p.id(), p.merchant(), p.date(), p.amount(), high));
            }
        }
    }

    /** Far above the middle amount, and also well above the high ones: grocery bills vary a lot without being wrong. */
    private void addIfFarAbove(Payment p, List<BigDecimal> sorted, List<Alert> alerts) {
        BigDecimal usual = percentile(sorted, p.amount(), 0.5);
        BigDecimal high = percentile(sorted, p.amount(), 0.9);
        if (p.amount().compareTo(usual.multiply(UNUSUAL)) >= 0 && p.amount().compareTo(high.multiply(ABOVE_THE_HIGH_ONES)) >= 0) {
            alerts.add(new Alert(AlertType.UNUSUAL_AMOUNT, p.id(), p.merchant(), p.date(), p.amount(), usual));
        }
    }

    private static List<BigDecimal> sorted(List<Payment> payments) {
        return payments.stream().map(Payment::amount).sorted().toList();
    }

    /** The middle (0.5) or high (0.9) amount of the others. One huge payment cannot move it the way it moves an average. */
    private static BigDecimal percentile(List<BigDecimal> sorted, BigDecimal except, double share) {
        int own = Collections.binarySearch(sorted, except);
        int index = (int) ((sorted.size() - 1) * share);
        return sorted.get(index >= own ? index + 1 : index);
    }
}

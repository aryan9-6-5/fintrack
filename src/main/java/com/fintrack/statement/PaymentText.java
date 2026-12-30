package com.fintrack.statement;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Turns a bank's line, such as "UPI-CORNER CAFE-cafe@bank-4098123", into a name and a category. */
final class PaymentText {

    private static final Set<String> NOISE = Set.of("upi", "pos", "neft", "imps", "rtgs", "ach", "nach", "ecs", "dr", "cr",
            "d", "c", "p2m", "p2a", "p2p", "to", "by", "from", "transfer", "payment", "purchase", "debit", "credit", "card",
            "bil", "inb", "online", "pvt", "ltd", "limited", "private", "autopay", "mandate", "si", "ref", "no", "txn");
    private static final Pattern CASH = Pattern.compile("\\b(atm|atw|nwd|cash wdl|cash withdrawal)\\b");

    // Order matters: the first match wins.
    private static final Map<String, Pattern> CATEGORIES = new LinkedHashMap<>();

    static {
        category("Rent", "rent|landlord");
        category("Groceries", "grocer\\w*|supermarket|bigbasket|blinkit|zepto|instamart|dmart|kirana|fresh");
        category("Food", "cafe|restaurant|swiggy|zomato|bakery|pizza|kitchen|foods?|bites?|biryani");
        category("Travel", "metro|uber|ola|rapido|irctc|railways?|airlines?|indigo|bus|fuel|petrol\\w*|parking|cabs?");
        category("Entertainment", "netflix|spotify|hotstar|prime video|youtube|cinemas?|streaming|music");
        category("Bills", "electricity|broadband|airtel|jio|vodafone|gas|water|recharge|insurance|power");
        category("Health", "pharmacy|hospital|clinic|medical|gym|apollo|diagnostics");
        category("Shopping", "amazon|flipkart|myntra|ajio|stores?|mart|bazaar|electronics|fashion");
    }

    private PaymentText() {
    }

    private static void category(String name, String words) {
        CATEGORIES.put(name, Pattern.compile("\\b(" + words + ")\\b"));
    }

    static String merchant(String description) {
        if (CASH.matcher(description.toLowerCase(Locale.ROOT)).find()) {
            return "Cash withdrawal";
        }
        for (String part : description.split("[-/*:|]+")) {
            StringBuilder name = new StringBuilder();
            for (String word : part.trim().split("\\s+")) {
                // Reference numbers, card numbers and UPI addresses change with every payment.
                if (word.isEmpty() || word.contains("@") || word.matches(".*\\d.*") || NOISE.contains(word.toLowerCase(Locale.ROOT))) {
                    continue;
                }
                name.append(name.isEmpty() ? "" : " ").append(titleCase(word));
            }
            if (name.toString().replaceAll("[^\\p{L}]", "").length() >= 3) {
                return name.substring(0, Math.min(name.length(), 60));
            }
        }
        return description.substring(0, Math.min(description.length(), 60));
    }

    static String category(String description) {
        String text = description.toLowerCase(Locale.ROOT);
        return CATEGORIES.entrySet().stream().filter(e -> e.getValue().matcher(text).find())
                .map(Map.Entry::getKey).findFirst().orElse("Other");
    }

    private static String titleCase(String word) {
        return word.substring(0, 1).toUpperCase(Locale.ROOT) + word.substring(1).toLowerCase(Locale.ROOT);
    }
}

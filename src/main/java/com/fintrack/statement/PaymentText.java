package com.fintrack.statement;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Turns a bank's line, such as "UPI-CORNER CAFE-cafe@bank-4098123", into a name and a category. */
final class PaymentText {

    static final String CASH = "Cash withdrawal";

    /** Words banks add around the name. They say how the money moved, not who was paid. */
    private static final Set<String> NOISE = Set.of("upi", "pos", "neft", "imps", "rtgs", "ach", "nach", "ecs", "dr", "cr",
            "d", "c", "p2m", "p2a", "p2p", "to", "by", "from", "transfer", "payment", "purchase", "debit", "credit", "card",
            "bil", "inb", "online", "onl", "pvt", "ltd", "limited", "private", "autopay", "mandate", "si", "ref", "no", "txn",
            "ecom", "pur", "vps", "vin", "pcd", "mut", "ib", "billpay", "brn", "pymt", "bp", "ph", "phone", "sent", "using", "paym",
            "achdr", "achcr", "rev", "reversal", "refund", "ret", "mmt", "mob", "inf", "inft", "in", "via", "paid", "for",
            // The app behind a shop's QR sticker, not the shop.
            "paytm", "phonepe", "gpay", "bharatpe");
    /** Card lines end with the city of the terminal, which can differ between two visits to the same shop. */
    private static final Set<String> CITIES = Set.of("hyderabad", "secunderabad", "bangalore", "bengaluru", "mumbai", "delhi",
            "gurgaon", "gurugram", "noida", "chennai", "pune", "kolkata", "ahmedabad", "jaipur", "kochi", "vijayawada", "visakhapatnam");
    private static final Pattern CASH_WORDS = Pattern.compile("\\b(atm|atw|atl|nwd|cash wdl|cash withdrawal|cash advance)\\b");
    private static final Pattern UPI_ADDRESS = Pattern.compile("([\\w.\\-]+)@[a-zA-Z][\\w.]*");

    // Order matters: the first match wins.
    private static final Map<String, Pattern> CATEGORIES = new LinkedHashMap<>();

    static {
        category("Rent", "rent|landlord");
        category("Groceries", "grocer\\w*|supermarket|bigbasket|blinkit|zepto|instamart|dmart|\\w*kirana|fresh");
        category("Food", "cafe|restaurant|swiggy|zomato|bakery|pizza|kitchen|foods?|bites?|biryani");
        category("Travel", "\\w*metro|uber|ola|rapido|irctc|railways?|airlines?|indigo|bus|fuel|petrol\\w*|parking|cabs?");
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
        if (CASH_WORDS.matcher(description.toLowerCase(Locale.ROOT)).find()) {
            return CASH;
        }
        for (String part : description.split("[-/*:|]+")) {
            String name = name(part);
            if (letters(name) >= 3) {
                return cut(name);
            }
            // Some banks leave the name out and print only the UPI address.
            var address = UPI_ADDRESS.matcher(part.trim());
            if (address.matches()) {
                return cut(fromAddress(address.group(), address.group(1)));
            }
        }
        return cut(description);
    }

    private static String name(String part) {
        List<String> words = new ArrayList<>();
        for (String word : part.trim().split("\\s+")) {
            // Reference numbers, card numbers and UPI addresses change with every payment.
            if (!word.isEmpty() && !word.contains("@") && !word.matches(".*\\d.*") && !NOISE.contains(word.toLowerCase(Locale.ROOT))) {
                words.add(titleCase(word));
            }
        }
        while (words.size() > 1 && CITIES.contains(words.get(words.size() - 1).toLowerCase(Locale.ROOT))) {
            words.remove(words.size() - 1);
        }
        return String.join(" ", words);
    }

    /** "cornercafe@bank" is a name. "paytmqr2810050501@bank" is only a sticker number, so the whole address is kept apart. */
    private static String fromAddress(String address, String local) {
        long digits = local.chars().filter(Character::isDigit).count();
        String name = local.replaceAll("[\\d._-]+", " ").trim();
        return digits < 4 && letters(name) >= 3 ? titleCase(name) : address;
    }

    private static long letters(String text) {
        return text.codePoints().filter(Character::isLetter).count();
    }

    private static String cut(String text) {
        return text.substring(0, Math.min(text.length(), 60));
    }

    static String category(String description) {
        if (CASH.equals(merchant(description))) {
            return "Cash";
        }
        String text = description.toLowerCase(Locale.ROOT);
        return CATEGORIES.entrySet().stream().filter(e -> e.getValue().matcher(text).find())
                .map(Map.Entry::getKey).findFirst().orElse("Other");
    }

    private static String titleCase(String word) {
        return word.substring(0, 1).toUpperCase(Locale.ROOT) + word.substring(1).toLowerCase(Locale.ROOT);
    }
}

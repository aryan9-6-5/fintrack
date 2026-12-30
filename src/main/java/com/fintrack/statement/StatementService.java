package com.fintrack.statement;

import com.fintrack.auth.AuthRepository;
import com.fintrack.auth.User;
import com.fintrack.common.exception.ResourceNotFoundException;
import com.fintrack.transaction.Transaction;
import com.fintrack.transaction.TransactionRepository;
import com.fintrack.transaction.TransactionType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class StatementService {

    private final StatementParser parser;
    private final AuthRepository authRepository;
    private final TransactionRepository transactionRepository;

    @Transactional
    public ImportResult importStatement(String userEmail, byte[] file) {
        StatementParser.Parsed parsed = parser.parse(file);
        User user = authRepository.findByEmail(userEmail).orElseThrow(() -> new ResourceNotFoundException("User not found"));

        // Uploading the same period twice must not double it. Counting, rather than checking whether a row exists,
        // keeps two equal payments inside one statement: that is what a double charge looks like.
        Map<StatementRow, Integer> stored = new HashMap<>();
        for (Transaction t : transactionRepository.findAllByUserId(user.getId())) {
            stored.merge(new StatementRow(t.getOccurredOn(), t.getDescription(), t.getAmount().setScale(2), t.getType()), 1, Integer::sum);
        }
        List<Transaction> fresh = new ArrayList<>();
        for (StatementRow row : parsed.rows()) {
            if (stored.merge(row, -1, Integer::sum) >= 0) {
                continue;
            }
            fresh.add(Transaction.builder()
                    .user(user)
                    .amount(row.amount())
                    .type(row.type())
                    .category(row.type() == TransactionType.INCOME ? "Income" : PaymentText.category(row.description()))
                    .description(row.description())
                    .merchant(PaymentText.merchant(row.description()))
                    .occurredOn(row.date())
                    .build());
        }
        transactionRepository.saveAll(fresh);
        List<Long> skipped = parsed.skippedRows();
        return new ImportResult(fresh.size(), parsed.rows().size() - fresh.size(), skipped.size(), skipped.stream().limit(20).toList());
    }
}

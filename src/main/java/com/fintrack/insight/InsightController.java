package com.fintrack.insight;

import com.fintrack.auth.AuthRepository;
import com.fintrack.common.exception.ResourceNotFoundException;
import com.fintrack.transaction.TransactionRepository;
import com.fintrack.transaction.TransactionType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/insights")
@RequiredArgsConstructor
@Tag(name = "Insights", description = "Double charges, price rises, monthly payments and unusual amounts")
public class InsightController {

    private final InsightFinder finder;
    private final AuthRepository authRepository;
    private final TransactionRepository transactionRepository;

    @GetMapping
    @Operation(summary = "Payments worth a second look", description = "Looks at all stored spending. Income is left out.")
    public Insights get(Authentication user) {
        Long userId = authRepository.findByEmail(user.getName()).orElseThrow(() -> new ResourceNotFoundException("User not found")).getId();
        return finder.find(payments(userId, TransactionType.EXPENSE), payments(userId, TransactionType.INCOME));
    }

    private List<Payment> payments(Long userId, TransactionType type) {
        return transactionRepository.findAllByUserIdAndType(userId, type).stream()
                .map(t -> new Payment(t.getId(),
                        t.getOccurredOn() != null ? t.getOccurredOn() : t.getCreatedAt().toLocalDate(),
                        t.getMerchant() != null && !t.getMerchant().isBlank() ? t.getMerchant() : t.getCategory(),
                        t.getCategory(), t.getAmount()))
                .toList();
    }
}

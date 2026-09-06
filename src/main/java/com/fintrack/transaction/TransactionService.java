package com.fintrack.transaction;

import com.fintrack.auth.AuthRepository;
import com.fintrack.auth.User;
import com.fintrack.common.exception.ResourceNotFoundException;
import com.fintrack.fraud.FraudDetectionService;
import com.fintrack.transaction.dto.CategorySummaryResponse;
import com.fintrack.transaction.dto.TransactionRequest;
import com.fintrack.transaction.dto.TransactionResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class TransactionService {

    private final TransactionRepository transactionRepository;
    private final AuthRepository authRepository;
    private final TransactionMapper transactionMapper;
    private final FraudDetectionService fraudDetectionService;

    private User getUserByEmail(String email) {
        return authRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    @Transactional
    public TransactionResponse create(String userEmail, TransactionRequest request) {
        User user = getUserByEmail(userEmail);

        Transaction transaction = transactionMapper.toEntity(request);
        transaction.setUser(user);

        if (request.getDate() != null && !request.getDate().trim().isEmpty()) {
            try {
                String dateStr = request.getDate().trim();
                if (dateStr.length() == 10) {
                    java.time.LocalDate localDate = java.time.LocalDate.parse(dateStr);
                    transaction.setCreatedAt(localDate.atTime(12, 0, 0));
                } else {
                    transaction.setCreatedAt(java.time.LocalDateTime.parse(dateStr));
                }
            } catch (Exception e) {
                // Fall back to now
            }
        }

        BigDecimal average = transactionRepository.getAverageAmountByUserId(user.getId());
        boolean isFraud = fraudDetectionService.isFraudulent(request.getAmount(), average);
        transaction.setFlagged(isFraud);

        if (isFraud) {
            log.warn("[FRAUD-ALERT] Suspicious transaction detected! User: {}, Amount: {}, Historic Average: {}, Multiplier Threshold Exceeded",
                    userEmail, request.getAmount(), average);
        }

        Transaction saved = transactionRepository.save(transaction);
        log.info("[TX-CREATE] TxId: {}, User: {}, Amount: {}, Category: {}, Type: {}, Flagged: {}",
                saved.getId(), userEmail, saved.getAmount(), saved.getCategory(), saved.getType(), isFraud);
        return transactionMapper.toResponse(saved);
    }


    @Transactional(readOnly = true)
    public List<TransactionResponse> getAll(String userEmail) {
        User user = getUserByEmail(userEmail);
        return transactionRepository.findAllByUserId(user.getId()).stream()
                .map(transactionMapper::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public TransactionResponse getById(Long id, String userEmail) {
        User user = getUserByEmail(userEmail);
        Transaction transaction = transactionRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));
        return transactionMapper.toResponse(transaction);
    }

    @Transactional
    public TransactionResponse update(Long id, String userEmail, TransactionRequest request) {
        User user = getUserByEmail(userEmail);
        Transaction transaction = transactionRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));

        transactionMapper.updateEntityFromRequest(request, transaction);

        BigDecimal average = transactionRepository.getAverageAmountByUserId(user.getId());
        boolean isFraud = fraudDetectionService.isFraudulent(request.getAmount(), average);
        transaction.setFlagged(isFraud);

        if (isFraud) {
            log.warn("[FRAUD-ALERT] Updated transaction flagged suspicious! User: {}, TxId: {}, Amount: {}, Historic Average: {}",
                    userEmail, id, request.getAmount(), average);
        }

        Transaction updated = transactionRepository.save(transaction);
        log.info("[TX-UPDATE] TxId: {}, User: {}, Amount: {}, Flagged: {}", updated.getId(), userEmail, updated.getAmount(), isFraud);
        return transactionMapper.toResponse(updated);
    }

    @Transactional
    public void delete(Long id, String userEmail) {
        User user = getUserByEmail(userEmail);
        Transaction transaction = transactionRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));
        transactionRepository.delete(transaction);
        log.info("[TX-DELETE] TxId: {} deleted by User: {}", id, userEmail);
    }

    @Transactional(readOnly = true)
    public List<CategorySummaryResponse> getSummary(String userEmail, Integer month, Integer year) {
        User user = getUserByEmail(userEmail);
        return transactionRepository.getSummary(user.getId(), month, year);
    }
}

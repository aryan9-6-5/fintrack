package com.fintrack.transaction;

import com.fintrack.transaction.dto.CategorySummaryResponse;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface TransactionRepository extends JpaRepository<Transaction, Long> {

    List<Transaction> findAllByUserId(Long userId);

    Optional<Transaction> findByIdAndUserId(Long id, Long userId);

    List<Transaction> findAllByUserIdAndType(Long userId, TransactionType type);

    void deleteAllByUserId(Long userId);

    // The averages leave out one transaction, so an edited amount is not compared with itself.
    // They also never mix income with spending: a salary would hide every unusual payment.

    @Query("SELECT COALESCE(AVG(t.amount), 0) FROM Transaction t " +
           "WHERE t.user.id = :userId AND t.type = :type AND t.id <> :excludedId")
    BigDecimal getAverageAmount(@Param("userId") Long userId,
                                @Param("type") TransactionType type,
                                @Param("excludedId") Long excludedId);

    @Query("SELECT COALESCE(AVG(t.amount), 0) FROM Transaction t " +
           "WHERE t.user.id = :userId AND t.type = :type AND LOWER(t.category) = LOWER(:category) AND t.id <> :excludedId")
    BigDecimal getCategoryAverage(@Param("userId") Long userId,
                                  @Param("type") TransactionType type,
                                  @Param("category") String category,
                                  @Param("excludedId") Long excludedId);

    @Query("SELECT COUNT(t) FROM Transaction t " +
           "WHERE t.user.id = :userId AND t.type = :type AND LOWER(t.category) = LOWER(:category) AND t.id <> :excludedId")
    long countInCategory(@Param("userId") Long userId,
                         @Param("type") TransactionType type,
                         @Param("category") String category,
                         @Param("excludedId") Long excludedId);

    @Query("SELECT new com.fintrack.transaction.dto.CategorySummaryResponse(t.category, SUM(t.amount)) " +
           "FROM Transaction t " +
           "WHERE t.user.id = :userId " +
           "AND (:month IS NULL OR MONTH(t.occurredOn) = :month) " +
           "AND (:year IS NULL OR YEAR(t.occurredOn) = :year) " +
           "GROUP BY t.category")
    List<CategorySummaryResponse> getSummary(@Param("userId") Long userId,
                                             @Param("month") Integer month,
                                             @Param("year") Integer year);
}

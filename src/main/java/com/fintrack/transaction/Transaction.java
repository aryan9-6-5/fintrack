package com.fintrack.transaction;

import com.fintrack.auth.User;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "transactions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Transaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TransactionType type;

    @Column(nullable = false)
    private String category;

    @Column
    private String description;

    /** Who was paid. Worked out from the bank's text for imported rows. */
    @Column
    private String merchant;

    /** The day of the payment, which can be long before the row was created. */
    @Column
    private LocalDate occurredOn;

    @Column(nullable = false)
    @Builder.Default
    private boolean isFlagged = false;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        if (occurredOn == null) {
            occurredOn = createdAt.toLocalDate();
        }
    }
}

package com.fintrack.account;

import com.fintrack.auth.AuthRepository;
import com.fintrack.transaction.TransactionRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/account")
@RequiredArgsConstructor
@Tag(name = "Account")
public class AccountController {

    private final AuthRepository authRepository;
    private final TransactionRepository transactionRepository;

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    @Operation(summary = "Delete the account and everything in it")
    public void delete(Authentication user) {
        authRepository.findByEmail(user.getName()).ifPresent(u -> {
            transactionRepository.deleteAllByUserId(u.getId());
            authRepository.delete(u);
        });
    }
}

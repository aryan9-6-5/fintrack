package com.fintrack.auth;

import com.fintrack.auth.dto.*;
import com.fintrack.common.security.JwtUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.LocalDateTime;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final AuthRepository authRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final AuthenticationManager authenticationManager;
    private final SecureRandom secureRandom = new SecureRandom();

    public RegisterResponse register(RegisterRequest request) {
        if (authRepository.existsByEmail(request.getEmail())) {
            log.warn("[AUTH-REG-CONFLICT] Registration attempted for existing email: {}", request.getEmail());
            throw new IllegalArgumentException("Email is already registered");
        }

        String code = String.format("%06d", secureRandom.nextInt(1_000_000));

        User user = new User();
        user.setEmail(request.getEmail());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setTwoFactorCode(code);
        user.setTwoFactorExpiry(LocalDateTime.now().plusMinutes(10));
        user.setTwoFactorVerified(false);
        authRepository.save(user);

        log.info("[AUTH-REG-SUCCESS] New account created: {}. 2FA verification challenge issued.", user.getEmail());

        return RegisterResponse.builder()
                .message("Account created. Please complete 2FA authentication to activate your account.")
                .email(user.getEmail())
                .requires2FA(true)
                .demoCode(code)
                .build();
    }

    public Verify2faResponse verify2fa(Verify2faRequest request) {
        User user = authRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> {
                    log.warn("[AUTH-2FA-FAILED] 2FA verification attempted for non-existent user: {}", request.getEmail());
                    return new BadCredentialsException("User not registered.");
                });

        if (user.isTwoFactorVerified()) {
            return Verify2faResponse.builder()
                    .verified(true)
                    .message("Account is already 2FA verified. Please sign in.")
                    .build();
        }

        if (user.getTwoFactorCode() == null || !user.getTwoFactorCode().equals(request.getCode().trim())) {
            log.warn("[AUTH-2FA-FAILED] Invalid 2FA code entered for user: {}", request.getEmail());
            throw new BadCredentialsException("Invalid 2FA verification code. Please check and try again.");
        }

        if (user.getTwoFactorExpiry() == null || user.getTwoFactorExpiry().isBefore(LocalDateTime.now())) {
            log.warn("[AUTH-2FA-EXPIRED] 2FA code expired for user: {}", request.getEmail());
            throw new BadCredentialsException("2FA code has expired. Please register again or request a new code.");
        }

        user.setTwoFactorVerified(true);
        user.setTwoFactorCode(null);
        user.setTwoFactorExpiry(null);
        authRepository.save(user);

        log.info("[AUTH-2FA-SUCCESS] 2FA successfully verified for user: {}. Account activated.", user.getEmail());

        return Verify2faResponse.builder()
                .verified(true)
                .message("2FA verified successfully. Please sign in with your credentials.")
                .build();
    }

    public AuthResponse login(LoginRequest request) {
        if (!authRepository.existsByEmail(request.getEmail())) {
            log.warn("[AUTH-LOGIN-FAILED] Login attempt for non-existent user: {}", request.getEmail());
            throw new BadCredentialsException("User not registered. Please register first.");
        }

        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword())
            );
        } catch (BadCredentialsException ex) {
            log.warn("[AUTH-LOGIN-FAILED] Bad password for user: {}", request.getEmail());
            throw new BadCredentialsException("Incorrect password. Please try again.");
        }

        User user = authRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new BadCredentialsException("User not registered. Please register first."));

        if (!user.isTwoFactorVerified()) {
            log.warn("[AUTH-LOGIN-BLOCKED] Login blocked - 2FA pending for user: {}", user.getEmail());
            throw new BadCredentialsException("Account 2FA is not verified. Please complete 2FA verification before signing in.");
        }

        String token = jwtUtil.generateToken(user.getEmail());
        log.info("[AUTH-LOGIN-SUCCESS] User authenticated successfully: {}", user.getEmail());
        return new AuthResponse(token);
    }
}

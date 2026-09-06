package com.fintrack.auth;

import com.fintrack.auth.dto.AuthResponse;
import com.fintrack.auth.dto.LoginRequest;
import com.fintrack.auth.dto.RegisterRequest;
import com.fintrack.auth.dto.RegisterResponse;
import com.fintrack.auth.dto.Verify2faRequest;
import com.fintrack.auth.dto.Verify2faResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.fintrack.common.exception.ApiErrorResponse;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Endpoints for user registration, 2FA, and login")
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    @Operation(summary = "Register a new user", description = "Creates a new user account and initiates 2FA verification.")
    @ApiResponse(responseCode = "201", description = "User registered successfully, 2FA required")
    @ApiResponse(responseCode = "400", description = "Invalid input or email already exists", 
                 content = @Content(schema = @Schema(implementation = ApiErrorResponse.class)))
    public ResponseEntity<RegisterResponse> register(@Valid @RequestBody RegisterRequest request) {
        return new ResponseEntity<>(authService.register(request), HttpStatus.CREATED);
    }

    @PostMapping("/verify-2fa")
    @Operation(summary = "Verify 2FA code", description = "Validates the 6-digit 2FA code to activate user account.")
    @ApiResponse(responseCode = "200", description = "2FA verified successfully")
    @ApiResponse(responseCode = "401", description = "Invalid or expired 2FA code", 
                 content = @Content(schema = @Schema(implementation = ApiErrorResponse.class)))
    public ResponseEntity<Verify2faResponse> verify2fa(@Valid @RequestBody Verify2faRequest request) {
        return ResponseEntity.ok(authService.verify2fa(request));
    }

    @PostMapping("/login")
    @Operation(summary = "Login user", description = "Authenticates credentials and returns a JWT token. Requires completed 2FA.")
    @ApiResponse(responseCode = "200", description = "Login successful")
    @ApiResponse(responseCode = "401", description = "Invalid credentials or unverified 2FA", 
                 content = @Content(schema = @Schema(implementation = ApiErrorResponse.class)))
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }
}

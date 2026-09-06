package com.fintrack.auth.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Schema(description = "Response returned after user registration")
public class RegisterResponse {

    @Schema(description = "Status message", example = "Account created. Please complete 2FA verification.")
    private String message;

    @Schema(description = "User email address", example = "user@example.com")
    private String email;

    @Schema(description = "Whether 2FA verification is required", example = "true")
    private boolean requires2FA;

    @Schema(description = "Verification code (provided in dev mode for quick verification)", example = "123456")
    private String demoCode;
}

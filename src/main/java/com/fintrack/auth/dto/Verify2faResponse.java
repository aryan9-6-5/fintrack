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
@Schema(description = "Response returned after 2FA code verification")
public class Verify2faResponse {

    @Schema(description = "Whether verification succeeded", example = "true")
    private boolean verified;

    @Schema(description = "Result message", example = "2FA verified successfully. Please login with your credentials.")
    private String message;
}

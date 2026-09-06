package com.fintrack.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintrack.auth.dto.LoginRequest;
import com.fintrack.auth.dto.RegisterRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    @DisplayName("Should successfully complete full register to 2FA to login flow")
    void fullAuthFlow() throws Exception {
        // 1. Register
        RegisterRequest registerRequest = new RegisterRequest("flow@example.com", "secure123");
        
        String registerResponseJson = mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(registerRequest)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.requires2FA").value(true))
                .andExpect(jsonPath("$.demoCode").isNotEmpty())
                .andReturn().getResponse().getContentAsString();

        String demoCode = objectMapper.readTree(registerResponseJson).get("demoCode").asText();

        // 2. Verify 2FA
        com.fintrack.auth.dto.Verify2faRequest verifyRequest = new com.fintrack.auth.dto.Verify2faRequest("flow@example.com", demoCode);
        mockMvc.perform(post("/api/auth/verify-2fa")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(verifyRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        // 3. Login
        LoginRequest loginRequest = new LoginRequest("flow@example.com", "secure123");
        
        mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(loginRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    @DisplayName("Should return 401 Unauthorized for incorrect password")
    void loginWrongPasswordReturns401() throws Exception {
        // 1. Register
        RegisterRequest registerRequest = new RegisterRequest("fail@example.com", "secure123");
        
        String registerResponseJson = mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(registerRequest)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String demoCode = objectMapper.readTree(registerResponseJson).get("demoCode").asText();

        // 2. Verify 2FA so user is active
        com.fintrack.auth.dto.Verify2faRequest verifyRequest = new com.fintrack.auth.dto.Verify2faRequest("fail@example.com", demoCode);
        mockMvc.perform(post("/api/auth/verify-2fa")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(verifyRequest)))
                .andExpect(status().isOk());

        // 3. Login with wrong password
        LoginRequest loginRequest = new LoginRequest("fail@example.com", "wrong_guess");
        
        mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(loginRequest)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /api/transactions — should return 401 without token")
    void shouldRejectUnauthenticatedRequest() throws Exception {
        mockMvc.perform(get("/api/transactions"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Should return 401 Unauthorized for invalid JWT")
    void invalidJwtReturns401() throws Exception {
        mockMvc.perform(get("/api/transactions")
                .header("Authorization", "Bearer invalid.token.value"))
                .andExpect(status().isUnauthorized());
    }
}

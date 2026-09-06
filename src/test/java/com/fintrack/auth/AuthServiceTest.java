package com.fintrack.auth;

import com.fintrack.auth.dto.*;
import com.fintrack.common.security.JwtUtil;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private AuthRepository authRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private JwtUtil jwtUtil;
    @Mock
    private AuthenticationManager authenticationManager;

    @InjectMocks
    private AuthService authService;

    @Test
    @DisplayName("Should successfully register a new user with 2FA requirement")
    void registerSuccess() {
        RegisterRequest request = new RegisterRequest("test@example.com", "password");
        
        when(authRepository.existsByEmail(request.getEmail())).thenReturn(false);
        when(passwordEncoder.encode(request.getPassword())).thenReturn("hashed_password");

        RegisterResponse response = authService.register(request);

        assertThat(response.isRequires2FA()).isTrue();
        assertThat(response.getDemoCode()).hasSize(6);
        assertThat(response.getEmail()).isEqualTo("test@example.com");
        verify(authRepository).save(any(User.class));
    }

    @Test
    @DisplayName("Should throw exception when registering duplicate email")
    void registerDuplicateEmail() {
        RegisterRequest request = new RegisterRequest("test@example.com", "password");
        
        when(authRepository.existsByEmail(request.getEmail())).thenReturn(true);

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Email is already registered");
                
        verify(authRepository, never()).save(any(User.class));
    }

    @Test
    @DisplayName("Should successfully verify valid 2FA code")
    void verify2faSuccess() {
        Verify2faRequest request = new Verify2faRequest("test@example.com", "123456");
        User mockUser = new User();
        mockUser.setEmail("test@example.com");
        mockUser.setTwoFactorCode("123456");
        mockUser.setTwoFactorExpiry(java.time.LocalDateTime.now().plusMinutes(5));
        mockUser.setTwoFactorVerified(false);

        when(authRepository.findByEmail("test@example.com")).thenReturn(Optional.of(mockUser));

        Verify2faResponse response = authService.verify2fa(request);

        assertThat(response.isVerified()).isTrue();
        assertThat(mockUser.isTwoFactorVerified()).isTrue();
        verify(authRepository).save(mockUser);
    }

    @Test
    @DisplayName("Should throw exception for invalid 2FA code")
    void verify2faInvalidCode() {
        Verify2faRequest request = new Verify2faRequest("test@example.com", "999999");
        User mockUser = new User();
        mockUser.setEmail("test@example.com");
        mockUser.setTwoFactorCode("123456");
        mockUser.setTwoFactorExpiry(java.time.LocalDateTime.now().plusMinutes(5));

        when(authRepository.findByEmail("test@example.com")).thenReturn(Optional.of(mockUser));

        assertThatThrownBy(() -> authService.verify2fa(request))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Invalid 2FA verification code. Please check and try again.");
    }

    @Test
    @DisplayName("Should login successfully when 2FA is verified")
    void loginSuccess() {
        LoginRequest request = new LoginRequest("test@example.com", "password");
        User mockUser = new User();
        mockUser.setEmail(request.getEmail());
        mockUser.setTwoFactorVerified(true);
        
        when(authRepository.existsByEmail(request.getEmail())).thenReturn(true);
        when(authRepository.findByEmail(request.getEmail())).thenReturn(Optional.of(mockUser));
        when(jwtUtil.generateToken(request.getEmail())).thenReturn("mocked_jwt_token");

        AuthResponse response = authService.login(request);

        assertThat(response.getToken()).isEqualTo("mocked_jwt_token");
        verify(authenticationManager).authenticate(
                new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword())
        );
    }

    @Test
    @DisplayName("Should block login when 2FA is unverified")
    void loginUnverified2fa() {
        LoginRequest request = new LoginRequest("test@example.com", "password");
        User mockUser = new User();
        mockUser.setEmail(request.getEmail());
        mockUser.setTwoFactorVerified(false);
        
        when(authRepository.existsByEmail(request.getEmail())).thenReturn(true);
        when(authRepository.findByEmail(request.getEmail())).thenReturn(Optional.of(mockUser));

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Account 2FA is not verified. Please complete 2FA verification before signing in.");
    }

    @Test
    @DisplayName("Should throw exception on wrong password")
    void loginWrongPassword() {
        LoginRequest request = new LoginRequest("test@example.com", "wrong_password");
        
        when(authRepository.existsByEmail(request.getEmail())).thenReturn(true);
        doThrow(new BadCredentialsException("Bad credentials"))
                .when(authenticationManager).authenticate(any(UsernamePasswordAuthenticationToken.class));

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Incorrect password. Please try again.");
    }

    @Test
    @DisplayName("Should throw exception when login user is not found")
    void loginUserNotFound() {
        LoginRequest request = new LoginRequest("notfound@example.com", "password");
        
        when(authRepository.existsByEmail(request.getEmail())).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("User not registered. Please register first.");
    }
}

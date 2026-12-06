package com.surtiventas.backend.auth;

import com.surtiventas.backend.auth.dto.AuthResponse;
import com.surtiventas.backend.auth.dto.ForgotPasswordRequest;
import com.surtiventas.backend.auth.dto.LoginRequest;
import com.surtiventas.backend.auth.dto.RefreshRequest;
import com.surtiventas.backend.auth.dto.RegisterRequest;
import com.surtiventas.backend.auth.dto.ResetPasswordTokenRequest;
import com.surtiventas.backend.auth.dto.TwoFactorVerifyRequest;
import com.surtiventas.backend.auth.dto.UserSummary;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final PasswordResetService passwordReset;

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        return ResponseEntity.ok(authService.login(request, http));
    }

    @PostMapping("/2fa/verify")
    public ResponseEntity<AuthResponse> verify(@Valid @RequestBody TwoFactorVerifyRequest request, HttpServletRequest http) {
        return ResponseEntity.ok(authService.verifyTwoFactor(request.challenge(), request.code(), http));
    }

    /** Always 200, whether or not the email exists. */
    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, Object>> forgot(@Valid @RequestBody ForgotPasswordRequest request, HttpServletRequest http) {
        passwordReset.requestReset(request.email(), http);
        return ResponseEntity.ok(Map.of("emailEnabled", passwordReset.mailEnabled()));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> reset(@Valid @RequestBody ResetPasswordTokenRequest request, HttpServletRequest http) {
        passwordReset.reset(request.token(), request.password(), http);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(@Valid @RequestBody RefreshRequest request) {
        return ResponseEntity.ok(authService.refresh(request.refreshToken()));
    }

    @PostMapping("/logout")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<Void> logout(@Valid @RequestBody RefreshRequest request) {
        authService.logout(request.refreshToken());
        return ResponseEntity.noContent().build();
    }

    /**
     * B2B ERP, no public self-signup — only an administrator provisions new
     * accounts for the other roles.
     */
    @PostMapping("/register")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<UserSummary> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }
}

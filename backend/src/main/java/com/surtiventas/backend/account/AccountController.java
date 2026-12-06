package com.surtiventas.backend.account;

import com.surtiventas.backend.audit.AuditService;
import com.surtiventas.backend.auth.AuthService;
import com.surtiventas.backend.auth.RefreshTokenRepository;
import com.surtiventas.backend.auth.TwoFactorService;
import com.surtiventas.backend.auth.dto.AuthResponse;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.User;
import com.surtiventas.backend.user.UserRepository;
import com.surtiventas.backend.user.UserService;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** The signed-in user's own security settings: password and two-step verification. */
@RestController
@RequestMapping("/api/account")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
public class AccountController {

    private final UserService userService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenRepository refreshTokens;
    private final TwoFactorService twoFactor;
    private final AuthService authService;
    private final AuditService audit;

    public record SecurityStatus(String email, String fullName, boolean twoFactorEnabled, int recoveryCodesLeft) {}

    public record ChangePasswordRequest(
            @NotBlank String currentPassword,
            @NotBlank @Size(min = 8, message = "La contraseña nueva debe tener al menos 8 caracteres") String newPassword) {}

    public record CodeRequest(@NotBlank String code) {}

    public record PasswordConfirm(@NotBlank String password) {}

    public record RecoveryCodes(List<String> codes) {}

    @GetMapping("/security")
    public SecurityStatus status(@AuthenticationPrincipal CustomUserDetails me) {
        User user = userService.findById(me.getId());
        return new SecurityStatus(user.getEmail(), user.getFullName(), user.isTwoFactorEnabled(),
                twoFactor.recoveryCodesLeft(user));
    }

    /** Changes the password and closes every other session; returns fresh tokens for this device. */
    @PostMapping("/password")
    @Transactional
    public AuthResponse changePassword(@AuthenticationPrincipal CustomUserDetails me,
                                       @Valid @RequestBody ChangePasswordRequest request, HttpServletRequest http) {
        User user = userService.findById(me.getId());
        requirePassword(user, request.currentPassword());
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "La contraseña nueva debe ser distinta a la actual");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        refreshTokens.revokeAllForUser(user.getId());
        audit.security("CAMBIO_CLAVE", user, user.getEmail(), "Cambió su contraseña", http);
        return authService.reissue(user);
    }

    @PostMapping("/2fa/setup")
    public TwoFactorService.Setup setup(@AuthenticationPrincipal CustomUserDetails me) {
        return twoFactor.setup(userService.findById(me.getId()));
    }

    @PostMapping("/2fa/enable")
    public RecoveryCodes enable(@AuthenticationPrincipal CustomUserDetails me, @Valid @RequestBody CodeRequest request,
                                HttpServletRequest http) {
        User user = userService.findById(me.getId());
        List<String> codes = twoFactor.enable(user, request.code());
        audit.security("2FA_ACTIVADO", user, user.getEmail(), "Activó la verificación en dos pasos", http);
        return new RecoveryCodes(codes);
    }

    @PostMapping("/2fa/disable")
    public ResponseEntity<Void> disable(@AuthenticationPrincipal CustomUserDetails me,
                                        @Valid @RequestBody PasswordConfirm request, HttpServletRequest http) {
        User user = userService.findById(me.getId());
        requirePassword(user, request.password());
        twoFactor.disable(user);
        audit.security("2FA_DESACTIVADO", user, user.getEmail(), "Desactivó la verificación en dos pasos", http);
        return ResponseEntity.noContent().build();
    }

    private void requirePassword(User user, String raw) {
        if (!passwordEncoder.matches(raw, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "La contraseña actual no es correcta");
        }
    }
}

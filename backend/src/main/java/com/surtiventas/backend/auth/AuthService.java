package com.surtiventas.backend.auth;

import com.surtiventas.backend.audit.AuditService;
import com.surtiventas.backend.auth.dto.AuthResponse;
import com.surtiventas.backend.auth.dto.LoginRequest;
import com.surtiventas.backend.auth.dto.RegisterRequest;
import com.surtiventas.backend.auth.dto.UserSummary;
import com.surtiventas.backend.audit.AuditLogRepository;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.security.jwt.JwtService;
import com.surtiventas.backend.user.User;
import com.surtiventas.backend.user.UserService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

@Service
@RequiredArgsConstructor
public class AuthService {

    static final String LOGIN = "LOGIN";
    static final String LOGIN_FAILED = "LOGIN_FALLIDO";
    static final String TWO_FACTOR_FAILED = "2FA_FALLIDO";
    /** Failed passwords per email before a 15-minute pause (counted across every backend). */
    static final int MAX_LOGIN_FAILURES = 8;
    static final int MAX_CODE_FAILURES = 5;

    private final AuthenticationManager authenticationManager;
    private final UserService userService;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;
    private final TwoFactorService twoFactor;
    private final AuditService audit;
    private final AuditLogRepository auditLogs;

    @Transactional
    public AuthResponse login(LoginRequest request, HttpServletRequest http) {
        String email = request.email().trim();
        if (recentFailures(LOGIN_FAILED, email, Duration.ofMinutes(15)) >= MAX_LOGIN_FAILURES) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Demasiados intentos fallidos. Espera 15 minutos o recupera tu contraseña");
        }
        CustomUserDetails userDetails;
        try {
            var authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(email, request.password()));
            userDetails = (CustomUserDetails) authentication.getPrincipal();
        } catch (AuthenticationException e) {
            audit.security(LOGIN_FAILED, null, email, "Intento de ingreso fallido", http);
            throw e;
        }
        User user = userDetails.getUser();
        if (user.isTwoFactorEnabled()) {
            return AuthResponse.challenge(jwtService.generateChallenge(user.getId(), user.getEmail()));
        }
        audit.security(LOGIN, user, user.getEmail(), "Inició sesión", http);
        return buildAuthResponse(user);
    }

    /** Second step: the code from the authenticator app (or a recovery code) for a fresh challenge. */
    @Transactional
    public AuthResponse verifyTwoFactor(String challenge, String code, HttpServletRequest http) {
        Long userId = jwtService.parseChallenge(challenge);
        if (userId == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "La verificación expiró. Ingresa de nuevo tu contraseña");
        }
        User user = userService.findById(userId);
        if (!user.isActive() || !user.isTwoFactorEnabled()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "La verificación expiró. Ingresa de nuevo tu contraseña");
        }
        if (recentFailures(TWO_FACTOR_FAILED, user.getEmail(), Duration.ofMinutes(10)) >= MAX_CODE_FAILURES) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Demasiados códigos incorrectos. Espera 10 minutos");
        }
        if (!twoFactor.check(user, code)) {
            audit.security(TWO_FACTOR_FAILED, user, user.getEmail(), "Código de verificación incorrecto", http);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "El código no es correcto");
        }
        audit.security(LOGIN, user, user.getEmail(), "Inició sesión (verificación en dos pasos)", http);
        return buildAuthResponse(user);
    }

    @Transactional
    public AuthResponse refresh(String rawRefreshToken) {
        RefreshTokenService.RotationResult result = refreshTokenService.rotate(rawRefreshToken);
        String accessToken = jwtService.generateAccessToken(new CustomUserDetails(result.user()));
        return new AuthResponse(accessToken, result.rawToken(), jwtService.getAccessTokenExpirationMs(),
                UserSummary.from(result.user()));
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        refreshTokenService.revoke(rawRefreshToken);
    }

    @Transactional
    public UserSummary register(RegisterRequest request) {
        User user = userService.createUser(request.email(), request.password(), request.fullName(), request.role());
        return UserSummary.from(user);
    }

    /** New tokens for this device after the user changed their password (every other session is closed). */
    @Transactional
    public AuthResponse reissue(User user) {
        return buildAuthResponse(user);
    }

    private long recentFailures(String action, String email, Duration window) {
        return auditLogs.countRecent(action, email, Instant.now().minus(window));
    }

    private AuthResponse buildAuthResponse(User user) {
        CustomUserDetails userDetails = new CustomUserDetails(user);
        String accessToken = jwtService.generateAccessToken(userDetails);
        String refreshToken = refreshTokenService.issue(user);
        return new AuthResponse(accessToken, refreshToken, jwtService.getAccessTokenExpirationMs(),
                UserSummary.from(user));
    }
}

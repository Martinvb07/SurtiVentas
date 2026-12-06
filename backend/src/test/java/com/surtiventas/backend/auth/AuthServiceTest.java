package com.surtiventas.backend.auth;

import com.surtiventas.backend.audit.AuditLogRepository;
import com.surtiventas.backend.audit.AuditService;
import com.surtiventas.backend.auth.dto.AuthResponse;
import com.surtiventas.backend.auth.dto.LoginRequest;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.security.jwt.JwtService;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import com.surtiventas.backend.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private UserService userService;
    @Mock
    private JwtService jwtService;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private TwoFactorService twoFactor;
    @Mock
    private AuditService audit;
    @Mock
    private AuditLogRepository auditLogs;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(authenticationManager, userService, jwtService, refreshTokenService,
                twoFactor, audit, auditLogs);
    }

    private static User user(boolean twoFactorEnabled) {
        return User.builder()
                .id(1L)
                .email("vendedor@surtiventas.com")
                .fullName("Vendedor Uno")
                .role(Role.VENDEDOR)
                .active(true)
                .twoFactorEnabled(twoFactorEnabled)
                .build();
    }

    private void authenticates(User user) {
        CustomUserDetails details = new CustomUserDetails(user);
        when(authenticationManager.authenticate(any()))
                .thenReturn(new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities()));
    }

    @Test
    void loginReturnsTokenPairOnValidCredentials() {
        User user = user(false);
        authenticates(user);
        when(jwtService.generateAccessToken(any())).thenReturn("access-token");
        when(jwtService.getAccessTokenExpirationMs()).thenReturn(900000L);
        when(refreshTokenService.issue(user)).thenReturn("refresh-token");

        AuthResponse response = authService.login(new LoginRequest("vendedor@surtiventas.com", "password123"), null);

        assertThat(response.accessToken()).isEqualTo("access-token");
        assertThat(response.refreshToken()).isEqualTo("refresh-token");
        assertThat(response.user().email()).isEqualTo("vendedor@surtiventas.com");
        assertThat(response.user().role()).isEqualTo(Role.VENDEDOR);
        verify(audit).security(eq(AuthService.LOGIN), eq(user), any(), any(), any());
    }

    @Test
    void loginThrowsOnBadCredentialsAndRecordsTheFailure() {
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad credentials"));

        assertThatThrownBy(() -> authService.login(new LoginRequest("vendedor@surtiventas.com", "wrong"), null))
                .isInstanceOf(BadCredentialsException.class);
        verify(audit).security(eq(AuthService.LOGIN_FAILED), eq(null), eq("vendedor@surtiventas.com"), any(), any());
    }

    @Test
    void tooManyFailuresBlockTheEmailBeforeCheckingThePassword() {
        when(auditLogs.countRecent(eq(AuthService.LOGIN_FAILED), eq("vendedor@surtiventas.com"), any()))
                .thenReturn((long) AuthService.MAX_LOGIN_FAILURES);

        assertThatThrownBy(() -> authService.login(new LoginRequest("vendedor@surtiventas.com", "x"), null))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
        verify(authenticationManager, never()).authenticate(any());
    }

    @Test
    void twoFactorAccountGetsOnlyAChallenge() {
        authenticates(user(true));
        when(jwtService.generateChallenge(1L, "vendedor@surtiventas.com")).thenReturn("challenge");

        AuthResponse response = authService.login(new LoginRequest("vendedor@surtiventas.com", "password123"), null);

        assertThat(response.twoFactorRequired()).isTrue();
        assertThat(response.challenge()).isEqualTo("challenge");
        assertThat(response.accessToken()).isNull();
        verify(refreshTokenService, never()).issue(any());
    }

    @Test
    void rightCodeTurnsTheChallengeIntoTokens() {
        User user = user(true);
        when(jwtService.parseChallenge("challenge")).thenReturn(1L);
        when(userService.findById(1L)).thenReturn(user);
        when(twoFactor.check(user, "123456")).thenReturn(true);
        when(jwtService.generateAccessToken(any())).thenReturn("access-token");
        when(refreshTokenService.issue(user)).thenReturn("refresh-token");

        AuthResponse response = authService.verifyTwoFactor("challenge", "123456", null);

        assertThat(response.accessToken()).isEqualTo("access-token");
    }

    @Test
    void wrongCodeIsRejectedAndRecorded() {
        User user = user(true);
        when(jwtService.parseChallenge("challenge")).thenReturn(1L);
        when(userService.findById(1L)).thenReturn(user);
        when(twoFactor.check(user, "000000")).thenReturn(false);

        assertThatThrownBy(() -> authService.verifyTwoFactor("challenge", "000000", null))
                .isInstanceOf(ApiException.class);
        verify(audit).security(eq(AuthService.TWO_FACTOR_FAILED), eq(user), any(), any(), any());
        verify(refreshTokenService, never()).issue(any());
    }

    @Test
    void expiredChallengeIsRejected() {
        when(jwtService.parseChallenge("old")).thenReturn(null);

        assertThatThrownBy(() -> authService.verifyTwoFactor("old", "123456", null))
                .isInstanceOf(ApiException.class);
    }
}

package com.surtiventas.backend.auth.dto;

/**
 * Tokens after a sign-in. When the account has two-step verification the
 * first answer carries only {@code twoFactorRequired} and a 5-minute
 * {@code challenge}; the tokens come after POST /api/auth/2fa/verify.
 */
public record AuthResponse(
        String accessToken,
        String refreshToken,
        Long expiresIn,
        UserSummary user,
        Boolean twoFactorRequired,
        String challenge
) {
    public AuthResponse(String accessToken, String refreshToken, long expiresIn, UserSummary user) {
        this(accessToken, refreshToken, expiresIn, user, null, null);
    }

    public static AuthResponse challenge(String challenge) {
        return new AuthResponse(null, null, null, null, true, challenge);
    }
}

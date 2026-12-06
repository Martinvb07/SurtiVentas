package com.surtiventas.backend.auth;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

class TotpServiceTest {

    private final TotpService totp = new TotpService();
    /** RFC 6238 test key "12345678901234567890". */
    private final String rfcSecret = TotpService.base32("12345678901234567890".getBytes(StandardCharsets.US_ASCII));

    @Test
    void matchesTheRfcTestVectors() {
        // RFC 6238 appendix B, SHA-1, last six digits.
        assertThat(totp.codeAt(rfcSecret, 59)).isEqualTo("287082");
        assertThat(totp.codeAt(rfcSecret, 1111111109)).isEqualTo("081804");
        assertThat(totp.codeAt(rfcSecret, 1234567890)).isEqualTo("005924");
    }

    @Test
    void acceptsOneStepOfClockDriftButNotMore() {
        long now = 1_700_000_000L;
        String code = totp.codeAt(rfcSecret, now);
        assertThat(totp.verify(rfcSecret, code, now)).isTrue();
        assertThat(totp.verify(rfcSecret, code, now + 30)).isTrue();
        assertThat(totp.verify(rfcSecret, code, now - 30)).isTrue();
        assertThat(totp.verify(rfcSecret, code, now + 95)).isFalse();
        assertThat(totp.verify(rfcSecret, "12345", now)).isFalse();
        assertThat(totp.verify(rfcSecret, "abcdef", now)).isFalse();
    }

    @Test
    void base32RoundTrips() {
        String secret = totp.newSecret();
        assertThat(secret).hasSize(32).matches("[A-Z2-7]+");
        assertThat(TotpService.base32(TotpService.unbase32(secret))).isEqualTo(secret);
        assertThat(totp.otpauthUrl(secret, "a@b.co")).startsWith("otpauth://totp/SurtiVentas%3Aa%40b.co?secret=" + secret);
    }

    @Test
    void recoveryCodesAreEightReadableCodes() {
        var codes = TwoFactorService.newRecoveryCodes();
        assertThat(codes).hasSize(8).allMatch(c -> c.matches("[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}"));
        assertThat(codes).doesNotHaveDuplicates();
    }
}

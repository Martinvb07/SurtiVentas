package com.surtiventas.backend.auth;

import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.user.User;
import com.surtiventas.backend.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;

/**
 * Two-step verification with an authenticator app. The secret is saved when
 * setup starts but only switched on once the user proves the app shows the
 * right code. Recovery codes are one-use and stored hashed.
 */
@Service
@RequiredArgsConstructor
public class TwoFactorService {

    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int RECOVERY_CODES = 8;

    private final TotpService totp;
    private final UserRepository userRepository;

    public record Setup(String secret, String otpauthUrl) {}

    @Transactional
    public Setup setup(User user) {
        if (user.isTwoFactorEnabled()) {
            throw new ApiException(HttpStatus.CONFLICT, "La verificación en dos pasos ya está activa");
        }
        String secret = totp.newSecret();
        user.setTwoFactorSecret(secret);
        userRepository.save(user);
        return new Setup(secret, totp.otpauthUrl(secret, user.getEmail()));
    }

    /** Turns it on once the code from the app checks out; returns the recovery codes (shown only once). */
    @Transactional
    public List<String> enable(User user, String code) {
        if (user.isTwoFactorEnabled()) {
            throw new ApiException(HttpStatus.CONFLICT, "La verificación en dos pasos ya está activa");
        }
        if (user.getTwoFactorSecret() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Primero escanea el código QR");
        }
        if (!totp.verify(user.getTwoFactorSecret(), code)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "El código no es correcto. Revisa la hora del celular e intenta de nuevo");
        }
        List<String> codes = newRecoveryCodes();
        user.setTwoFactorEnabled(true);
        user.setTwoFactorRecovery(String.join(",", codes.stream().map(TwoFactorService::hash).toList()));
        userRepository.save(user);
        return codes;
    }

    @Transactional
    public void disable(User user) {
        user.setTwoFactorEnabled(false);
        user.setTwoFactorSecret(null);
        user.setTwoFactorRecovery(null);
        userRepository.save(user);
    }

    /** A 6-digit code from the app, or one of the recovery codes (which is then used up). */
    @Transactional
    public boolean check(User user, String code) {
        if (!user.isTwoFactorEnabled() || code == null) return false;
        String trimmed = code.trim();
        if (trimmed.replaceAll("\\s", "").matches("\\d{6}")) {
            return totp.verify(user.getTwoFactorSecret(), trimmed);
        }
        String normalized = trimmed.toUpperCase().replaceAll("[^A-Z0-9]", "");
        if (normalized.length() != 8 || user.getTwoFactorRecovery() == null) return false;
        String h = hash(normalized.substring(0, 4) + "-" + normalized.substring(4));
        List<String> left = new ArrayList<>(Arrays.asList(user.getTwoFactorRecovery().split(",")));
        if (!left.remove(h)) return false;
        user.setTwoFactorRecovery(String.join(",", left));
        userRepository.save(user);
        return true;
    }

    public int recoveryCodesLeft(User user) {
        String r = user.getTwoFactorRecovery();
        return r == null || r.isBlank() ? 0 : r.split(",").length;
    }

    static List<String> newRecoveryCodes() {
        List<String> codes = new ArrayList<>();
        for (int i = 0; i < RECOVERY_CODES; i++) {
            StringBuilder sb = new StringBuilder();
            for (int j = 0; j < 8; j++) {
                if (j == 4) sb.append('-');
                sb.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            }
            codes.add(sb.toString());
        }
        return codes;
    }

    static String hash(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}

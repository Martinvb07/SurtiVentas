package com.surtiventas.backend.auth;

import com.surtiventas.backend.audit.AuditService;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.mail.MailService;
import com.surtiventas.backend.user.User;
import com.surtiventas.backend.user.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

/**
 * "Forgot my password": a one-use link by email, valid 30 minutes. The answer
 * never says whether the email exists, so it can't be used to find accounts.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PasswordResetService {

    static final Duration VALIDITY = Duration.ofMinutes(30);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokens;
    private final RefreshTokenRepository refreshTokens;
    private final PasswordEncoder passwordEncoder;
    private final MailService mail;
    private final AuditService audit;

    @Value("${app.public-url:http://localhost:4200}")
    private String publicUrl;

    @Transactional
    public void requestReset(String email, HttpServletRequest http) {
        User user = userRepository.findByEmail(email.trim()).orElse(null);
        if (user == null || !user.isActive()) return;
        // One email a minute per account is plenty, and stops anyone flooding an inbox.
        if (tokens.countRecent(user.getId(), Instant.now().minusSeconds(60)) > 0) return;

        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant now = Instant.now();
        tokens.save(PasswordResetToken.builder()
                .user(user)
                .tokenHash(TwoFactorService.hash(raw))
                .createdAt(now)
                .expiresAt(now.plus(VALIDITY))
                .build());

        String link = publicUrl.replaceAll("/+$", "") + "/reset-password?token=" + raw;
        boolean sent = mail.send(user.getEmail(), "Restablece tu contraseña de SurtiVentas", html(user, link));
        if (!sent) log.warn("Recuperación de contraseña pedida para {} pero el correo no está configurado o falló", user.getEmail());
        audit.security("RECUPERAR_CLAVE", user, user.getEmail(),
                sent ? "Pidió restablecer la contraseña (correo enviado)" : "Pidió restablecer la contraseña (correo no enviado)", http);
    }

    @Transactional
    public void reset(String rawToken, String newPassword, HttpServletRequest http) {
        PasswordResetToken token = tokens.findByHash(TwoFactorService.hash(rawToken.trim()))
                .filter(t -> t.getUsedAt() == null && t.getExpiresAt().isAfter(Instant.now()))
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST,
                        "El enlace ya se usó o venció. Pide uno nuevo"));
        User user = token.getUser();
        if (!user.isActive()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "El enlace ya se usó o venció. Pide uno nuevo");
        }
        token.setUsedAt(Instant.now());
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        refreshTokens.revokeAllForUser(user.getId());
        audit.security("CLAVE_RESTABLECIDA", user, user.getEmail(), "Restableció su contraseña con el enlace del correo", http);
    }

    public boolean mailEnabled() {
        return mail.enabled();
    }

    private static String html(User user, String link) {
        String name = HtmlUtils.htmlEscape(user.getFullName().split(" ")[0]);
        String href = HtmlUtils.htmlEscape(link);
        return """
                <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#1f2d3a">
                  <h2 style="color:#1b4a7a;margin:0 0 12px">Restablecer contraseña</h2>
                  <p>Hola %s, alguien (ojalá tú) pidió cambiar la contraseña de tu cuenta de SurtiVentas.</p>
                  <p style="margin:24px 0">
                    <a href="%s" style="background:#e89b2e;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">
                      Crear nueva contraseña</a>
                  </p>
                  <p style="font-size:13px;color:#5b6b7b">El enlace sirve una sola vez y vence en 30 minutos.
                  Si no fuiste tú, ignora este correo: tu contraseña sigue igual.</p>
                </div>
                """.formatted(name, href);
    }
}

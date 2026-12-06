package com.surtiventas.backend.mail;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

/** Plain HTML emails (no attachments). */
@Service
@RequiredArgsConstructor
@Slf4j
public class MailService {

    private final ObjectProvider<JavaMailSender> mailSender;

    @Value("${app.mail.from:SurtiVentas <no-reply@surtiventas.co>}")
    private String from;

    public boolean enabled() {
        return mailSender.getIfAvailable() != null;
    }

    /** Sends the email; false when mail isn't configured or the server refused it. */
    public boolean send(String to, String subject, String html) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || to == null || to.isBlank()) return false;
        try {
            MimeMessage mime = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mime, false, "UTF-8");
            helper.setFrom(from);
            helper.setTo(to.trim());
            helper.setSubject(subject);
            helper.setText(html, true);
            sender.send(mime);
            return true;
        } catch (MessagingException | MailException e) {
            log.warn("No se pudo enviar el correo a {}: {}", to, e.getMessage());
            return false;
        }
    }
}

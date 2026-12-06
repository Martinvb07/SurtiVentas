package com.surtiventas.backend.audit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.surtiventas.backend.user.User;
import jakarta.persistence.criteria.Predicate;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuditService {

    private static final ZoneId ZONE = ZoneId.of("America/Bogota");
    private static final int MAX_DETAILS = 2000;

    private final AuditLogRepository repository;
    private final ObjectMapper objectMapper;

    @Value("${app.audit.retention-days:730}")
    private int retentionDays;

    /** Saves an entry in its own transaction: auditing must never break (or roll back) the request. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(AuditLog entry) {
        try {
            if (entry.getCreatedAt() == null) entry.setCreatedAt(Instant.now());
            if (entry.getDescription() != null && entry.getDescription().length() > 300) {
                entry.setDescription(entry.getDescription().substring(0, 300));
            }
            repository.save(entry);
        } catch (RuntimeException e) {
            log.warn("No se pudo registrar la auditoría: {}", e.getMessage());
        }
    }

    /** Sign-ins, failed sign-ins and other security events that don't go through a mutating endpoint. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void security(String action, User user, String email, String description, HttpServletRequest request) {
        record(AuditLog.builder()
                .action(action)
                .entity("Sesión")
                .userId(user != null ? user.getId() : null)
                .userEmail(user != null ? user.getEmail() : email)
                .userName(user != null ? user.getFullName() : null)
                .userRole(user != null ? user.getRole().name() : null)
                .description(description)
                .ip(request != null ? clientIp(request) : null)
                .method(request != null ? request.getMethod() : null)
                .path(request != null ? request.getRequestURI() : null)
                .build());
    }

    public static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) return forwarded.split(",")[0].trim();
        String real = request.getHeader("X-Real-IP");
        return real != null && !real.isBlank() ? real : request.getRemoteAddr();
    }

    /** The request body without passwords, tokens or codes, shortened. Null when it isn't JSON. */
    String sanitize(String body) {
        if (body == null || body.isBlank()) return null;
        try {
            JsonNode node = objectMapper.readTree(body);
            scrub(node);
            String json = objectMapper.writeValueAsString(node);
            return json.length() > MAX_DETAILS ? json.substring(0, MAX_DETAILS) + "…" : json;
        } catch (Exception e) {
            return null;
        }
    }

    private static void scrub(JsonNode node) {
        if (node instanceof ObjectNode obj) {
            Iterator<String> names = obj.fieldNames();
            List<String> secret = new ArrayList<>();
            while (names.hasNext()) {
                String n = names.next();
                String lower = n.toLowerCase(Locale.ROOT);
                if (lower.contains("password") || lower.contains("token") || lower.contains("secret")
                        || lower.equals("code") || lower.contains("signature") || lower.contains("photo")
                        || lower.contains("image") || lower.contains("base64")) {
                    secret.add(n);
                } else {
                    scrub(obj.get(n));
                }
            }
            secret.forEach(n -> obj.put(n, "•••"));
        } else if (node != null && node.isArray()) {
            node.forEach(AuditService::scrub);
        }
    }

    /** Target state of a transition, the record's name and the order it refers to, when the body says them. */
    AuditDescriber.Hints hintsOf(String body) {
        if (body == null || body.isBlank()) return AuditDescriber.Hints.NONE;
        try {
            JsonNode node = objectMapper.readTree(body);
            if (node == null || !node.isObject()) return AuditDescriber.Hints.NONE;
            return new AuditDescriber.Hints(text(node, "targetStatus", "status"),
                    text(node, "storeName", "name", "fullName", "title"), text(node, "orderId"));
        } catch (Exception e) {
            return AuditDescriber.Hints.NONE;
        }
    }

    private static String text(JsonNode node, String... fields) {
        for (String f : fields) {
            JsonNode v = node.get(f);
            if (v != null && (v.isTextual() || v.isNumber()) && !v.asText().isBlank()) {
                String t = v.asText().trim();
                return t.length() > 80 ? t.substring(0, 80) + "…" : t;
            }
        }
        return null;
    }

    @Transactional(readOnly = true)
    public Page<AuditLog> search(Long userId, String entity, String action, String q, LocalDate from, LocalDate to,
                                 int page, int size) {
        Specification<AuditLog> spec = (root, query, cb) -> {
            List<Predicate> p = new ArrayList<>();
            if (userId != null) p.add(cb.equal(root.get("userId"), userId));
            if (entity != null && !entity.isBlank()) p.add(cb.equal(root.get("entity"), entity));
            if (action != null && !action.isBlank()) p.add(cb.equal(root.get("action"), action));
            if (from != null) p.add(cb.greaterThanOrEqualTo(root.get("createdAt"), from.atStartOfDay(ZONE).toInstant()));
            if (to != null) p.add(cb.lessThan(root.get("createdAt"), to.plusDays(1).atStartOfDay(ZONE).toInstant()));
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
                p.add(cb.or(
                        cb.like(cb.lower(root.get("description")), like),
                        cb.like(cb.lower(root.get("userName")), like),
                        cb.like(cb.lower(root.get("userEmail")), like),
                        cb.like(cb.lower(root.get("details")), like),
                        cb.like(root.get("entityId"), q.trim())));
            }
            return cb.and(p.toArray(Predicate[]::new));
        };
        return repository.findAll(spec, PageRequest.of(page, Math.min(size, 200), Sort.by(Sort.Direction.DESC, "createdAt", "id")));
    }

    @Transactional(readOnly = true)
    public List<String> entities() {
        return repository.distinctEntities();
    }

    /** Keeps the trail for {@code app.audit.retention-days} (two years by default). */
    @Scheduled(cron = "0 50 3 * * *", zone = "America/Bogota")
    @Transactional
    public void purge() {
        int removed = repository.deleteOlderThan(Instant.now().minus(retentionDays, ChronoUnit.DAYS));
        if (removed > 0) log.info("Auditoría: {} registros de más de {} días eliminados", removed, retentionDays);
    }
}

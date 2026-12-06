package com.surtiventas.backend.audit;

import com.surtiventas.backend.security.CustomUserDetails;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.lang.NonNull;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

/**
 * Records every successful change made through the API (POST, PUT, PATCH,
 * DELETE). Runs inside the security chain, so the signed-in user is known.
 */
@Component
@RequiredArgsConstructor
public class AuditFilter extends OncePerRequestFilter {

    private static final Set<String> MUTATING = Set.of("POST", "PUT", "PATCH", "DELETE");

    /** Reads that happen to be POSTs, and the auth endpoints the service audits itself. */
    private static final List<String> SKIP = List.of(
            "/api/auth/", "/api/account/", "/api/exports/", "/api/pricing/quote", "/api/products/fefo-plan");

    private final AuditService auditService;

    @Override
    protected boolean shouldNotFilter(@NonNull HttpServletRequest request) {
        String path = request.getRequestURI();
        return !MUTATING.contains(request.getMethod()) || !path.startsWith("/api/")
                || SKIP.stream().anyMatch(path::startsWith);
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response,
                                    @NonNull FilterChain chain) throws ServletException, IOException {
        boolean multipart = request.getContentType() != null && request.getContentType().startsWith("multipart/");
        HttpServletRequest wrapped = multipart ? request : new ContentCachingRequestWrapper(request, 8192);
        try {
            chain.doFilter(wrapped, response);
        } finally {
            if (response.getStatus() < 400) {
                String body = wrapped instanceof ContentCachingRequestWrapper c
                        ? new String(c.getContentAsByteArray(), StandardCharsets.UTF_8) : null;
                record(request, response.getStatus(), body);
            }
        }
    }

    private void record(HttpServletRequest request, int status, String body) {
        String path = request.getRequestURI();
        AuditDescriber.Described d = AuditDescriber.describe(request.getMethod(), path, auditService.hintsOf(body));
        AuditLog.AuditLogBuilder entry = AuditLog.builder()
                .action(d.action())
                .entity(d.entity())
                .entityId(d.entityId())
                .description(d.description())
                .method(request.getMethod())
                .path(path.length() > 255 ? path.substring(0, 255) : path)
                .status(status)
                .ip(AuditService.clientIp(request))
                .details(auditService.sanitize(body));
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof CustomUserDetails u) {
            entry.userId(u.getUser().getId())
                    .userEmail(u.getUser().getEmail())
                    .userName(u.getUser().getFullName())
                    .userRole(u.getUser().getRole().name());
        }
        auditService.record(entry.build());
    }
}

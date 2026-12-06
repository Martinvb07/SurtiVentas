package com.surtiventas.backend.audit.dto;

import com.surtiventas.backend.audit.AuditLog;

import java.time.Instant;

public record AuditLogResponse(
        Long id,
        Instant createdAt,
        Long userId,
        String userName,
        String userEmail,
        String userRole,
        String action,
        String entity,
        String entityId,
        String description,
        String method,
        String path,
        String ip,
        String details
) {
    public static AuditLogResponse from(AuditLog a) {
        return new AuditLogResponse(a.getId(), a.getCreatedAt(), a.getUserId(), a.getUserName(), a.getUserEmail(),
                a.getUserRole(), a.getAction(), a.getEntity(), a.getEntityId(), a.getDescription(), a.getMethod(),
                a.getPath(), a.getIp(), a.getDetails());
    }
}

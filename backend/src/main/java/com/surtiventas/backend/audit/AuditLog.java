package com.surtiventas.backend.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** One entry of the audit trail: who did what, when, from where. Never updated. */
@Entity
@Table(name = "audit_log")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "user_email", length = 150)
    private String userEmail;

    @Column(name = "user_name", length = 150)
    private String userName;

    @Column(name = "user_role", length = 30)
    private String userRole;

    @Column(nullable = false, length = 20)
    private String action;

    @Column(length = 60)
    private String entity;

    @Column(name = "entity_id", length = 40)
    private String entityId;

    @Column(nullable = false, length = 300)
    private String description;

    @Column(length = 10)
    private String method;

    @Column(length = 255)
    private String path;

    private Integer status;

    @Column(length = 64)
    private String ip;

    @Column(columnDefinition = "TEXT")
    private String details;
}

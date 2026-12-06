package com.surtiventas.backend.audit;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long>, JpaSpecificationExecutor<AuditLog> {

    @Query("select distinct a.entity from AuditLog a where a.entity is not null order by a.entity")
    List<String> distinctEntities();

    /** Recent failures, for throttling sign-in and code guessing across every backend instance. */
    @Query("select count(a) from AuditLog a where a.action = :action and lower(a.userEmail) = lower(:email) and a.createdAt > :since")
    long countRecent(@Param("action") String action, @Param("email") String email, @Param("since") Instant since);

    @Modifying
    @Query("delete from AuditLog a where a.createdAt < :before")
    int deleteOlderThan(@Param("before") Instant before);
}

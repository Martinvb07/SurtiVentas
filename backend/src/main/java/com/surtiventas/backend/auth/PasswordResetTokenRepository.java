package com.surtiventas.backend.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {

    @Query("select t from PasswordResetToken t join fetch t.user where t.tokenHash = :hash")
    Optional<PasswordResetToken> findByHash(@Param("hash") String hash);

    @Query("select count(t) from PasswordResetToken t where t.user.id = :userId and t.createdAt > :since")
    long countRecent(@Param("userId") Long userId, @Param("since") Instant since);
}

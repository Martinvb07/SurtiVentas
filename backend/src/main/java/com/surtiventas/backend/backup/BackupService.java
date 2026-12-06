package com.surtiventas.backend.backup;

import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.notification.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The database copies the {@code backup} container leaves in the shared
 * folder. The app only reads them, and asks for a new one by dropping a
 * {@code .now} file the container watches.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class BackupService {

    private static final Pattern NAME = Pattern.compile("surtiventas-\\d{8}-\\d{6}(-[a-z-]+)?\\.sql\\.gz");

    private final NotificationService notifications;

    @Value("${app.backups.dir:/backups}")
    private String dir;

    @Value("${app.backups.max-age-hours:36}")
    private int maxAgeHours;

    public record BackupFile(String name, long size, Instant createdAt, String kind) {}

    public record BackupStatus(boolean available, boolean pending, boolean stale, Long hoursSinceLast,
                               int maxAgeHours, String lastError, long totalSize, BackupFile last,
                               List<BackupFile> files) {}

    public BackupStatus status() {
        Path root = Path.of(dir);
        if (!Files.isDirectory(root)) {
            return new BackupStatus(false, false, true, null, maxAgeHours, null, 0, null, List.of());
        }
        List<BackupFile> files = list(root);
        BackupFile last = files.isEmpty() ? null : files.get(0);
        Long hours = last == null ? null : Duration.between(last.createdAt(), Instant.now()).toHours();
        String error = null;
        try {
            Path err = root.resolve(".last-error");
            if (Files.exists(err)) error = Files.readString(err).trim();
        } catch (IOException ignored) {
            // just no error text
        }
        return new BackupStatus(true, Files.exists(root.resolve(".now")), hours == null || hours > maxAgeHours,
                hours, maxAgeHours, error, files.stream().mapToLong(BackupFile::size).sum(), last, files);
    }

    /** Asks the backup container for a copy now; it picks the request up within ~20 s. */
    public void requestNow() {
        Path root = Path.of(dir);
        if (!Files.isDirectory(root)) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "La carpeta de copias no está montada en el servidor");
        }
        try {
            Files.writeString(root.resolve(".now"), Instant.now().toString());
        } catch (IOException e) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo pedir la copia: " + e.getMessage());
        }
    }

    public Path file(String name) {
        if (name == null || !NAME.matcher(name).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Nombre de copia inválido");
        }
        Path path = Path.of(dir).resolve(name);
        if (!Files.isRegularFile(path)) throw new ApiException(HttpStatus.NOT_FOUND, "La copia ya no existe");
        return path;
    }

    /** Every morning: tell the admins if the nightly copy didn't happen. */
    @Scheduled(cron = "0 15 8 * * *", zone = "America/Bogota")
    public void checkFreshness() {
        if (!Files.isDirectory(Path.of(dir))) return;
        BackupStatus s = status();
        if (s.stale()) {
            notifications.onBackupStale(s.hoursSinceLast() == null
                    ? "Todavía no hay ninguna copia de seguridad de la base de datos."
                    : "La última copia de seguridad tiene " + s.hoursSinceLast() + " horas. Revisa el servicio de copias.");
        }
    }

    static String kindOf(String name) {
        if (name.endsWith("-predeploy.sql.gz")) return "Antes de actualizar";
        if (name.endsWith("-manual.sql.gz")) return "Manual";
        if (name.endsWith("-pre-restore.sql.gz")) return "Antes de restaurar";
        return "Diaria";
    }

    private static List<BackupFile> list(Path root) {
        try (Stream<Path> s = Files.list(root)) {
            return s.filter(p -> NAME.matcher(p.getFileName().toString()).matches())
                    .map(p -> {
                        try {
                            String n = p.getFileName().toString();
                            return new BackupFile(n, Files.size(p), Files.getLastModifiedTime(p).toInstant(), kindOf(n));
                        } catch (IOException e) {
                            return null;
                        }
                    })
                    .filter(java.util.Objects::nonNull)
                    .sorted(Comparator.comparing(BackupFile::createdAt).reversed())
                    .toList();
        } catch (IOException e) {
            log.warn("No se pudo leer la carpeta de copias {}: {}", root, e.getMessage());
            return List.of();
        }
    }
}

#!/bin/bash
# Copias de seguridad de MySQL para SurtiVentas.
#
#   backup.sh            Bucle: una copia diaria a BACKUP_HOUR (hora Colombia)
#                        y otra cada vez que la app deja el archivo .now.
#   backup.sh once [etq] Una copia ya (la usa el deploy antes de actualizar).
#
# Copias en /backups como surtiventas-AAAAMMDD-HHMMSS[-etq].sql.gz; se borran
# las de más de BACKUP_KEEP_DAYS días. Se ejecuta en la imagen mysql:8.4.
set -uo pipefail

DIR=/backups
HOUR="${BACKUP_HOUR:-2}"
KEEP="${BACKUP_KEEP_DAYS:-14}"
DB="${MYSQL_DATABASE:?falta MYSQL_DATABASE}"
export MYSQL_PWD="${MYSQL_ROOT_PASSWORD:?falta MYSQL_ROOT_PASSWORD}"

# Colombia no tiene horario de verano: UTC-5 fijo, sin depender de tzdata.
now_co() { date -u -d '-5 hours' "$@"; }

dump() {
  local tag="${1:-}" name tmp
  name="surtiventas-$(now_co +%Y%m%d-%H%M%S)${tag:+-$tag}.sql.gz"
  tmp="$DIR/.${name}.part"
  echo "[backup] $(now_co '+%F %T') creando $name"
  if mysqldump -h mysql -u root --single-transaction --quick --routines --triggers --events \
       --no-tablespaces --set-gtid-purged=OFF --default-character-set=utf8mb4 "$DB" | gzip -6 > "$tmp" \
     && [ -s "$tmp" ] && gzip -t "$tmp"; then
    mv "$tmp" "$DIR/$name"
    rm -f "$DIR/.last-error"
    echo "[backup] listo $(du -h "$DIR/$name" | cut -f1)"
    find "$DIR" -maxdepth 1 -name 'surtiventas-*.sql.gz' -mtime +"$KEEP" -print -delete
    return 0
  fi
  rm -f "$tmp"
  echo "$(now_co '+%F %T') La copia falló (revisa: docker compose logs backup)" > "$DIR/.last-error"
  echo "[backup] ERROR: la copia falló" >&2
  return 1
}

mkdir -p "$DIR"

if [ "${1:-}" = "once" ]; then
  dump "${2:-}"
  exit $?
fi

echo "[backup] activo: copia diaria a las ${HOUR}:00 (Colombia), se guardan ${KEEP} días en $DIR"
last_day=""
while true; do
  if [ -f "$DIR/.now" ]; then
    rm -f "$DIR/.now"
    dump manual
  fi
  today=$(now_co +%F)
  if [ "$((10#$(now_co +%H)))" -ge "$HOUR" ] && [ "$today" != "$last_day" ]; then
    # Tras un reinicio no repite la copia del día si ya existe.
    if ! ls "$DIR"/surtiventas-"$(now_co +%Y%m%d)"-*.sql.gz >/dev/null 2>&1 || [ -n "$last_day" ]; then
      dump
    fi
    last_day="$today"
  fi
  sleep 20
done

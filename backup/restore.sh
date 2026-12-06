#!/bin/bash
# Restaura una copia de seguridad sobre la base de datos de SurtiVentas.
#
#   ./restore.sh /var/backups/surtiventas/surtiventas-20261206-020000.sql.gz
#
# Se corre en el VPS desde la carpeta de la app ($VPS_PATH/app). Antes de
# restaurar saca una copia "pre-restore" del estado actual, por si acaso.
set -euo pipefail

FILE="${1:-}"
ENV_FILE="${ENV_FILE:-../.env}"
[ -f "$FILE" ] || { echo "Uso: $0 <archivo .sql.gz>"; exit 1; }
[ -f "$ENV_FILE" ] || { echo "No encuentro $ENV_FILE (usa ENV_FILE=/ruta/.env $0 ...)"; exit 1; }
gzip -t "$FILE" || { echo "El archivo está dañado"; exit 1; }

DC="docker compose -p surtiventas --env-file $ENV_FILE"

echo "Vas a reemplazar TODA la base de datos con: $(basename "$FILE")"
read -r -p "Escribe RESTAURAR para continuar: " ok
[ "$ok" = "RESTAURAR" ] || { echo "Cancelado"; exit 1; }

echo "1/4 Copia del estado actual…"
$DC exec -T backup /backup.sh once pre-restore

echo "2/4 Deteniendo backends…"
$DC stop backend1 backend2

echo "3/4 Restaurando…"
gunzip -c "$FILE" | $DC exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -u root "$MYSQL_DATABASE"'

echo "4/4 Arrancando backends…"
$DC start backend1 backend2
echo "Listo. Restaurado $(basename "$FILE")"

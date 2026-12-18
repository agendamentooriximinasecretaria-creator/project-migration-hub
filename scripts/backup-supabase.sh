#!/usr/bin/env bash
set -Eeuo pipefail
if [[ -z "${SUPABASE_DB_URL:-}" ]]; then
  echo "Defina SUPABASE_DB_URL apenas nesta sessão do terminal. Não grave a connection string no Git." >&2
  exit 2
fi
for command_name in pg_dump pg_restore; do
  command -v "$command_name" >/dev/null 2>&1 || { echo "Instale PostgreSQL Client: $command_name" >&2; exit 2; }
done
umask 077
BACKUP_DIR="${CADVISITA_BACKUP_DIR:-./backups}"
mkdir -p -- "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" 2>/dev/null || true
STAMP="$(date -u +'%Y%m%dT%H%M%SZ')"
BACKUP_FILE="${BACKUP_DIR%/}/cadvisita-${STAMP}.dump"
[[ ! -e "$BACKUP_FILE" ]] || { echo "Backup já existe: $BACKUP_FILE" >&2; exit 1; }
pg_dump --no-owner --no-acl --format=custom --file="$BACKUP_FILE" "$SUPABASE_DB_URL"
pg_restore --list "$BACKUP_FILE" >/dev/null
chmod 600 "$BACKUP_FILE" 2>/dev/null || true
printf 'Backup criado e validado estruturalmente: %s\n' "$BACKUP_FILE"
printf 'Copie para armazenamento externo criptografado e registre a retenção.\n'

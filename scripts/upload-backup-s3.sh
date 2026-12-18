#!/bin/sh
# Загружает дампы БД из backups/<timestamp> в S3-совместимое хранилище (Beget S3)
# и удаляет из S3 бэкапы старше RETENTION_DAYS дней.
# Настройки берутся из окружения (Taskfile подгружает .env):
#   S3_BUCKET, S3_PREFIX, S3_ENDPOINT, S3_REGION, RETENTION_DAYS,
#   S3_ACCESS_KEY_ID + S3_SECRET_ACCESS_KEY (если не заданы — стандартные
#   credentials AWS CLI).
set -eu

dir="${1:?usage: $0 backups/<timestamp>}"
dir="${dir%/}"
ts="${2:-$(basename "$dir")}"

if [ ! -f "$dir/journal.dump" ] || [ ! -f "$dir/kratos.dump" ]; then
  echo "❌ Бэкап не найден: $dir" >&2
  exit 1
fi

if [ -z "${S3_BUCKET:-}" ]; then
  echo "ℹ️  S3_BUCKET не задан — загрузка в S3 пропущена (см. .env.example)"
  exit 0
fi

if ! command -v aws >/dev/null 2>&1; then
  echo "❌ aws CLI не найден — установите AWS CLI для загрузки в S3" >&2
  exit 1
fi

: "${S3_ENDPOINT:?S3_ENDPOINT не задан (см. .env.example)}"
: "${S3_REGION:?S3_REGION не задан (см. .env.example)}"
: "${S3_PREFIX?S3_PREFIX не задан (см. .env.example; пустое значение — корень бакета)}"
endpoint="$S3_ENDPOINT"
region="$S3_REGION"
prefix="$S3_PREFIX"
prefix="${prefix#/}"
prefix="${prefix%/}"
key_prefix="$ts"
if [ -n "$prefix" ]; then
  key_prefix="$prefix/$ts"
fi

if [ -n "${S3_ACCESS_KEY_ID:-}" ]; then
  export AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID"
  export AWS_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY:-}"
fi

aws_s3() {
  aws --endpoint-url "$endpoint" --region "$region" "$@"
}

for db in journal kratos; do
  aws_s3 s3 cp "$dir/$db.dump" "s3://$S3_BUCKET/$key_prefix/$db.dump" --only-show-errors
done

echo "☁️  Бэкап загружен: s3://$S3_BUCKET/$key_prefix/"

# Очистка старых бэкапов в S3 (кроме только что загруженного).
: "${RETENTION_DAYS:?RETENTION_DAYS не задан}"
retention_days="$RETENTION_DAYS"
case "$retention_days" in
  ''|*[!0-9]*)
    echo "❌ RETENTION_DAYS должен быть целым числом: $retention_days" >&2
    exit 1
    ;;
esac

if date -v-1d +%Y >/dev/null 2>&1; then
  cutoff=$(date -v-"${retention_days}"d +%Y-%m-%d_%H%M%S)
else
  cutoff=$(date -d "-${retention_days} days" +%Y-%m-%d_%H%M%S)
fi

list_path="s3://$S3_BUCKET/"
if [ -n "$prefix" ]; then
  list_path="s3://$S3_BUCKET/$prefix/"
fi

if ! listing=$(aws_s3 s3 ls "$list_path"); then
  echo "❌ Не удалось получить список бэкапов в S3: $list_path" >&2
  exit 1
fi

old_ts=$(
  printf '%s\n' "$listing" |
    awk '{ if ($1 == "PRE") { sub(/\/$/, "", $2); print $2 } }' |
    grep -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{6}$' |
    awk -v cutoff="$cutoff" -v current="$ts" '$0 < cutoff && $0 != current'
)

if [ -n "$old_ts" ]; then
  for old in $old_ts; do
    old_path="s3://$S3_BUCKET/$prefix/$old"
    if [ -z "$prefix" ]; then
      old_path="s3://$S3_BUCKET/$old"
    fi
    aws_s3 s3 rm "$old_path/" --recursive --only-show-errors
    echo "🗑️  Удалён старый бэкап из S3: $old_path/"
  done
else
  echo "ℹ️  Старых бэкапов в S3 нет (старше $retention_days дн.)"
fi

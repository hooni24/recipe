#!/bin/bash
# 레시피 백업: recipe 컨테이너 안의 SQLite(recipes.db)를 스냅샷(VACUUM INTO)하고 사진 폴더(uploads/)와 함께
# data/backups/ 에 tar.gz 로 저장한 뒤 R2 에도 올린다.
# 위치: ~/docker/recipe/ (docker-compose.yml, r2-upload.sh 와 같은 폴더). 이미지 갱신으로 반영되지 않으니 바뀌면 직접 복사할 것.
# 사용: bash backup.sh          # 정기 백업(daily): ~/scripts/backup.sh 가 매일 03:30 에 부른다. 30일 지난 파일 삭제
#       bash backup.sh manual   # 수동 백업: 자동으로 지우지 않는다
# 환경변수: SLACK_WEBHOOK(실패 알림), R2_*(없으면 업로드 생략, r2-upload.sh 참고), BACKUP_DIR, KEEP_DAYS(30),
#           SERVICE(recipe), CONTAINER_DATA_DIR(/app/data)
# 서비스를 멈추지 않는다. 무결성 검사를 통과한 백업만 최종 이름이 된다.
set -Eeuo pipefail
export PATH="$PATH:/usr/local/bin:/usr/bin:/bin"   # cron 은 PATH 가 짧다
umask 077   # 백업은 본인만 읽는다

cd "$(dirname "$0")"
SERVICE="${SERVICE:-recipe}"
DATA_DIR="${CONTAINER_DATA_DIR:-/app/data}"
BACKUP_DIR="${BACKUP_DIR:-$PWD/data/backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
SLACK_WEBHOOK="${SLACK_WEBHOOK:-}"
LOG_DIR="${LOG_DIR:-$PWD/shlog}"
mkdir -p "$LOG_DIR" "$BACKUP_DIR"
exec > >(tee -a "$LOG_DIR/backup.log") 2>&1

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

fail() {
  log "실패: $1"
  if [ -n "$SLACK_WEBHOOK" ]; then
    local esc
    esc=$(printf '%s' "[recipe.hooni24.com] :x: 백업 실패: $1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/ /g' | awk '{printf "%s\\n", $0}')
    curl -s -m 10 -o /dev/null -X POST -H 'Content-type: application/json' --data "{\"text\":\"$esc\"}" "$SLACK_WEBHOOK" || log "Slack 전송 실패"
  fi
  exit 1
}

PREFIX="${1:-daily}"
case "$PREFIX" in daily|manual) ;; *) echo "사용법: bash backup.sh [daily|manual]"; exit 1 ;; esac

exec 9>"$LOG_DIR/.backup.lock"
flock -n 9 || { log "다른 백업이 실행 중이라 건너뜀"; exit 0; }

FINAL="$BACKUP_DIR/recipe-$PREFIX-$(date '+%Y%m%d-%H%M%S').tar.gz"
TMP="$FINAL.tmp"
ERR_FILE="$LOG_DIR/.backup.err"
trap 'rm -f "$TMP" "$ERR_FILE"' EXIT
trap 'fail "예기치 못한 오류 (line $LINENO)"' ERR

# 컨테이너 안에서 실행: DB 스냅샷을 임시 폴더에 만들고 무결성을 확인한 뒤, 사진 폴더와 함께 tar 로 표준출력에 보낸다.
# readOnly 로 열어 파일이 없을 때 빈 DB 가 생기지 않게 한다. 사진은 파일명이 바뀌지 않는 파일이라 그대로 묶는다.
SNAPSHOT_JS='
const { DatabaseSync } = require("node:sqlite");
const [src, dst] = process.argv.slice(1);
const db = new DatabaseSync(`${src}/recipes.db`, { readOnly: true });
db.exec("PRAGMA busy_timeout = 5000");
db.prepare("VACUUM INTO ?").run(`${dst}/recipes.db`);
db.close();
const copy = new DatabaseSync(`${dst}/recipes.db`, { readOnly: true });
const result = copy.prepare("PRAGMA integrity_check").get().integrity_check;
copy.close();
if (result !== "ok") throw new Error("recipes.db 무결성 검사 실패");'

log "백업 시작: $(basename "$FINAL")"
if ! docker compose exec -T "$SERVICE" sh -c \
  'd=$(mktemp -d) || exit 1; trap "rm -rf $d" EXIT; node -e "$1" "$2" "$d" >&2 && mkdir -p "$2/uploads" && cp -r "$2/uploads" "$d/uploads" && tar -C "$d" -cf - recipes.db uploads' \
  sh "$SNAPSHOT_JS" "$DATA_DIR" 2>"$ERR_FILE" | gzip >"$TMP"; then
  fail "DB 스냅샷 실패: $(grep -m 1 -iE 'error|not running|실패' "$ERR_FILE" | head -c 300 || true)"
fi
listing=$(tar -tzf "$TMP") || fail "백업 파일을 읽을 수 없음"
grep -qx "recipes.db" <<<"$listing" || fail "백업에 recipes.db 가 없음"
grep -qx "uploads/" <<<"$listing" || fail "백업에 uploads 폴더가 없음"
mv "$TMP" "$FINAL"
log "백업 완료: $(basename "$FINAL") ($(wc -c <"$FINAL")바이트, 검증 통과)"

if [ "$PREFIX" = daily ]; then
  find "$BACKUP_DIR" -maxdepth 1 -name 'recipe-daily-*.tar.gz' -mtime +"$KEEP_DAYS" -print -delete | sed 's/^/오래된 백업 삭제: /'
fi

# 오프사이트(R2). 실패해도 로컬 백업은 남는다. R2 보관 기간은 버킷 수명 주기 규칙이 맡는다.
rc=0
reason=$(bash ./r2-upload.sh "$FINAL" 2>&1 >/dev/null) || rc=$?
case "$rc" in
  0) log "R2 업로드 완료: $(basename "$FINAL")" ;;
  10) log "R2 설정 없음, 오프사이트 업로드 생략" ;;
  *) fail "R2 업로드 실패(로컬 백업은 있음): $(tail -n 1 <<<"$reason")" ;;
esac

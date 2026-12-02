#!/bin/bash
# 서비스 자동 갱신 스크립트: 최신 이미지를 pull하고, 실행 중인 이미지와 다를 때만 재기동한다.
# 위치: ~/docker/recipe/image-update.sh (docker-compose.yml과 같은 디렉터리)
# 롤백 중(IMAGE_TAG 고정)에는 실행하지 말 것. latest를 다시 받아 덮어쓴다.
#
# 실행: crontab 래퍼(~/scripts/check_n_restart.sh)가 10분 간격으로 호출하고 Slack 주소를 SLACK_WEBHOOK으로 넘긴다.
#   SLACK_WEBHOOK="$SLACK_WEBHOOK_SERVER" bash ~/docker/recipe/image-update.sh
#
# 로그: ~/docker/recipe/shlog/update-YYYY-MM-DD.log (하루 한 파일)
#  - 날짜가 바뀐 뒤 처음 실행될 때 지난 날짜 로그를 gzip 압축, 압축본은 30일 뒤 삭제
#  - 스크립트의 stdout/stderr(docker 출력, 예기치 못한 오류 포함)도 모두 같은 파일에 남는다
#
# Slack 알림: SLACK_WEBHOOK이 있을 때만 보낸다(웹훅 URL은 이 파일/저장소에 넣지 않는다).
#  - 보냄: 갱신 완료, 갱신 후 컨테이너 이상, 예기치 못한 오류, 멈춘 컨테이너 재기동,
#          pull 실패·컨테이너 기동 실패(연속 실패 중엔 처음 1번만) / 복구
#  - 안 보냄: 변경 없음(평소 주기 실행)
#
# 패키지가 private 이면 이 서버에서 먼저 한 번 로그인해 둔다:
#   echo <PAT(read:packages)> | docker login ghcr.io -u <깃허브 계정> --password-stdin
#
# 동시 실행 방지: 이전 실행이 아직 도는 중이면 이번 주기는 건너뛴다(cron은 앞 실행을 기다리지 않는다).
set -Eeuo pipefail

# cron은 PATH가 짧다(docker·curl 위치가 다를 수 있음). 기존 PATH 뒤에 덧붙이므로 앞에 있는 명령이 우선한다.
PATH="$PATH:/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin"
export PATH

cd "$(dirname "$0")"

# 서비스·이미지는 환경변수로 바꿀 수 있다(기본: 레시피 사이트).
SERVICE="${SERVICE:-recipe}"
IMAGE="${IMAGE:-ghcr.io/hooni24/recipe:latest}"
LOG_DIR="${LOG_DIR:-shlog}"   # 스크립트가 이 폴더로 cd하므로 상대경로면 ~/docker/recipe/shlog
LOG_KEEP_DAYS=30
SLACK_WEBHOOK="${SLACK_WEBHOOK:-}"
RESTART_WAIT="${RESTART_WAIT:-5}"   # 재기동 후 상태 확인 전 대기(초)
NOTIFY_NAME="recipe.hooni24.com"
NOTIFY_TAG="[DEPLOY] $NOTIFY_NAME 배포"
PULL_FAIL_FLAG="$LOG_DIR/.pull_failed.$SERVICE"
UP_FAIL_FLAG="$LOG_DIR/.up_failed.$SERVICE"
LOCK_FILE="$LOG_DIR/.update.lock"

# ---- 로그 준비: 회전 → 정리 → 이후 모든 출력을 오늘 로그로 ----
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/update-$(date '+%Y-%m-%d').log"

for f in "$LOG_DIR"/update-*.log; do
  [ -e "$f" ] || continue          # 매칭되는 파일이 없을 때
  [ "$f" = "$LOG" ] && continue    # 오늘 로그는 그대로
  gzip -f "$f" || true             # 압축 실패해도 갱신 작업은 계속
done
find "$LOG_DIR" -name 'update-*.log.gz' -mtime +"$LOG_KEEP_DAYS" -delete || true

exec >>"$LOG" 2>&1

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] [$SERVICE] $*"; }

# 동시 실행 방지. 잠금 파일 fd는 스크립트가 끝나면 자동으로 풀린다. flock이 없는 환경에서는 건너뛴다.
if command -v flock >/dev/null 2>&1; then
  exec 9>"$LOCK_FILE"
  if ! flock -n 9; then
    log "이전 갱신이 아직 실행 중이라 이번 주기는 건너뜀"
    exit 0
  fi
fi

# Slack 전송. 실패해도 갱신 작업에는 영향을 주지 않는다.
# 사용: notify <아이콘> <메시지> [로그 끝 N줄 첨부(숫자)]
notify() {
  [ -n "$SLACK_WEBHOOK" ] || return 0
  local icon="$1" msg="$2" tail_n="${3:-0}" text esc
  text="$icon *$NOTIFY_TAG* $msg"
  if [ "$tail_n" -gt 0 ] 2>/dev/null; then
    text="$text
\`\`\`$(tail -n "$tail_n" "$LOG" 2>/dev/null)\`\`\`"
  fi
  esc=$(printf '%s' "$text" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/ /g' | awk '{printf "%s\\n", $0}')
  curl -s -m 10 -o /dev/null -X POST -H 'Content-type: application/json' \
    --data "{\"text\":\"$esc\"}" "$SLACK_WEBHOOK" || log "Slack 전송 실패"
  return 0
}

# set -e로 예기치 않게 종료될 때 어느 줄에서 죽었는지 남기고 Slack으로 알린다
trap 'rc=$?; line=$LINENO; log "오류로 중단 (line $line, exit $rc)"; notify ":x:" "오류로 중단 (line $line, exit $rc)" 20' ERR

# 서비스 컨테이너가 Running 상태인지 확인한다.
check_healthy() {
  local cid state
  cid=$(docker compose ps -q "$SERVICE" 2>/dev/null | head -n 1 || true)
  [ -n "$cid" ] || return 1
  state=$(docker inspect --format '{{.State.Running}}' "$cid" 2>/dev/null || echo "false")
  [ "$state" = "true" ]
}

if ! pull_err="$(docker compose pull "$SERVICE" 2>&1)"; then
  log "pull 실패 (네트워크 또는 GHCR 로그인 확인): $pull_err"
  # 연속 실패 중에는 처음 한 번만 알린다
  if [ ! -e "$PULL_FAIL_FLAG" ]; then
    notify ":warning:" "pull 실패 (네트워크 또는 GHCR 로그인 확인). 복구될 때까지 추가 알림 없음: ${pull_err:0:300}"
    touch "$PULL_FAIL_FLAG" || true
  fi
  exit 1
fi
if [ -e "$PULL_FAIL_FLAG" ]; then
  rm -f "$PULL_FAIL_FLAG" || true
  log "pull 복구"
  notify ":white_check_mark:" "pull 복구됨"
fi

latest=$(docker image inspect --format '{{.Id}}' "$IMAGE" 2>/dev/null || echo "none")

# 실행 중(또는 멈춘) 컨테이너가 쓰는 이미지와 비교한다.
container=$(docker compose ps -aq "$SERVICE" 2>/dev/null | head -n 1 || true)
running="none"
was_up="false"
if [ -n "$container" ]; then
  running=$(docker inspect --format '{{.Image}}' "$container" 2>/dev/null || echo "none")
  was_up=$(docker inspect --format '{{.State.Running}}' "$container" 2>/dev/null || echo "false")
fi

if [ "$running" = "$latest" ]; then
  # 이미지는 같아도 컨테이너가 죽어 있으면 살린다 (이미 떠 있으면 아무 일 없음)
  # 기동 실패가 계속되면 10분마다 알리지 않도록 연속 실패 중엔 처음 한 번만 알린다
  if ! up_err="$(docker compose up -d "$SERVICE" 2>&1)"; then
    log "컨테이너 기동 실패: $up_err"
    if [ ! -e "$UP_FAIL_FLAG" ]; then
      notify ":x:" "컨테이너 기동 실패(포트 충돌 여부 확인). 복구될 때까지 추가 알림 없음: ${up_err:0:300}"
      touch "$UP_FAIL_FLAG" || true
    fi
    exit 1
  fi
  if [ -e "$UP_FAIL_FLAG" ]; then
    rm -f "$UP_FAIL_FLAG" || true
    log "컨테이너 기동 복구"
    notify ":white_check_mark:" "컨테이너 기동 복구됨"
  fi
  if [ "$was_up" != "true" ]; then
    log "멈춰 있던 컨테이너 재기동"
    notify ":arrows_counterclockwise:" "멈춰 있던 컨테이너를 다시 띄움 (이미지 변경 없음)"
  fi
  exit 0
fi

short_old="${running:7:12}"; [ -n "$short_old" ] || short_old="none"
short_new="${latest:7:12}"
log "새 이미지 감지: $short_old -> $short_new, 재기동"
# --force-recreate: compose 는 같은 태그의 이미지 ID가 바뀌어도 기존 컨테이너를 그대로 둔다.
docker compose up --force-recreate --no-deps -d "$SERVICE"
# 정리 실패(다른 prune 동시 실행 등)가 갱신 결과를 뒤집지 않도록 무시한다
docker image prune -f >/dev/null 2>&1 || true

# 재기동 직후 바로 죽는 경우(포트 충돌 등)를 잡기 위해 잠시 기다렸다가 상태를 확인한다
sleep "$RESTART_WAIT"
if ! check_healthy; then
  log "재기동 후 컨테이너 상태 이상"
  notify ":x:" "새 이미지로 재기동했지만 컨테이너 상태 이상 ($short_old -> $short_new)" 20
  exit 1
fi

log "재기동 완료"
notify ":rocket:" "배포 완료 ($short_old -> $short_new)"

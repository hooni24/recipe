#!/bin/bash
# 백업 파일 한 개를 Cloudflare R2(S3 호환)로 올리고 크기로 확인한다. 호스트에 curl(7.75 이상)만 있으면 된다.
# 사용: bash r2-upload.sh <파일>   (backup.sh 가 호출한다)
# 필요한 환경변수(없으면 종료코드 10 = 건너뜀): R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
# 선택: R2_PREFIX(기본 backup/recipe.hooni24.com/), R2_ENDPOINT(시험용), R2_TIMEOUT(초, 기본 120)
# 종료코드: 0 성공, 10 설정 없음(건너뜀), 1 실패(마지막 stderr 줄이 사유, 비밀값은 담지 않는다)
# 위치: ~/docker/recipe/r2-upload.sh (backup.sh 와 같은 폴더). 이미지 갱신으로 반영되지 않으니 바뀌면 직접 복사할 것.
set -euo pipefail

file="${1:-}"
[ -n "$file" ] || { echo "사용법: r2-upload.sh <파일>" >&2; exit 1; }

for v in R2_ACCOUNT_ID R2_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY; do
  if [ -z "${!v:-}" ]; then
    echo "R2 설정 없음($v)" >&2
    exit 10
  fi
done

[ -f "$file" ] || { echo "업로드할 파일이 없음" >&2; exit 1; }

name=$(basename "$file")
prefix="${R2_PREFIX-backup/recipe.hooni24.com/}"
endpoint="${R2_ENDPOINT:-https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com}"
timeout="${R2_TIMEOUT:-120}"

# 주소·헤더에 들어가는 값은 안전한 문자만 허용한다(설정 실수가 요청 모양을 바꾸지 않게)
case "$name$prefix$R2_BUCKET$R2_ACCOUNT_ID" in
  *[!A-Za-z0-9._/-]*) echo "R2 이름에 허용되지 않은 문자가 있음" >&2; exit 1 ;;
esac

url="$endpoint/$R2_BUCKET/${prefix}${name}"
sha=$(sha256sum "$file" | cut -d' ' -f1)
size=$(wc -c < "$file" | tr -d ' ')
empty_sha="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# 키는 표준입력 설정(-K -)으로 넘겨 프로세스 목록에 보이지 않게 한다
r2curl() {
  printf 'user = "%s:%s"\n' "$R2_ACCESS_KEY_ID" "$R2_SECRET_ACCESS_KEY" |
    curl -sS -4 -m "$timeout" -K - --aws-sigv4 "aws:amz:auto:s3" "$@"
}

# 오류 본문(XML)에서 코드만 뽑는다
reason_of() {
  local code
  code=$(sed -n 's/.*<Code>\([^<]*\)<\/Code>.*/\1/p' "$1" 2>/dev/null | head -n 1)
  printf '%s' "${code:-응답 본문 없음}"
}

http=$(r2curl -o "$work/put.out" -w '%{http_code}' -X PUT \
  -H "x-amz-content-sha256: $sha" -T "$file" "$url") || {
  echo "R2 PUT 연결 실패(curl 종료 $?)" >&2; exit 1; }
case "$http" in
  2??) ;;
  *) echo "R2 PUT 실패 HTTP $http ($(reason_of "$work/put.out"))" >&2; exit 1 ;;
esac

http=$(r2curl -I -o "$work/head.out" -w '%{http_code}' \
  -H "x-amz-content-sha256: $empty_sha" "$url") || {
  echo "R2 확인(HEAD) 연결 실패(curl 종료 $?)" >&2; exit 1; }
case "$http" in
  2??) ;;
  *) echo "R2 확인(HEAD) 실패 HTTP $http" >&2; exit 1 ;;
esac

remote=$(tr -d '\r' < "$work/head.out" | awk 'tolower($1)=="content-length:" {print $2}' | tail -n 1)
if [ "$remote" != "$size" ]; then
  echo "R2 크기 불일치(로컬 $size, R2 ${remote:-없음})" >&2
  exit 1
fi

echo "R2 업로드 완료: ${prefix}${name} (${size} bytes)"

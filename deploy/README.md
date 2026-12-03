# 배포 (홈서버)

다른 프로젝트(hooni24.com 등)와 같은 구조다.

```
main 푸시 → GitHub Actions "publish"   테스트 → 이미지 빌드 → ghcr.io/hooni24/recipe:latest (+ 커밋 sha)
          → 서버 크론(3분)             ~/scripts/check_n_restart.sh 가 image-update.sh 를 불러 새 이미지면 재기동
          → cloudflared(systemd)       recipe.hooni24.com → http://localhost:9995
```

- main 에 병합하면 배포된다. 테스트가 실패하면 이미지가 만들어지지 않아 배포되지 않는다.
- 문서(`docs/`, `*.md`)와 `deploy/` 만 바뀐 푸시는 빌드하지 않는다. 이 폴더의 파일은 이미지에 들어가지 않으니 바꾸면 서버에 직접 복사한다.
- 배포·백업 알림은 Slack(SERVER 웹훅)으로 간다. 상시 컨테이너는 도즐 알림 대상이다.

## 서버 최초 설정

서버의 `~/docker/recipe/` 가 운영 폴더다.

```bash
mkdir -p ~/docker/recipe/data ~/docker/recipe/shlog
cp deploy/docker-compose.yml deploy/image-update.sh deploy/backup.sh deploy/r2-upload.sh ~/docker/recipe/
cp .env.example ~/docker/recipe/.env && chmod 600 ~/docker/recipe/.env
# .env 의 PASSWORD(가족 공용 비밀번호), SESSION_SECRET(openssl rand -hex 32)을 채운다
cd ~/docker/recipe && docker compose pull && docker compose up -d
curl -s localhost:9995/api/recipes      # → []
```

- GHCR 이미지는 private 이므로 서버가 한 번 로그인해 있어야 한다(다른 프로젝트와 같은 로그인): `docker login ghcr.io`.
- 호스트 포트는 9995(`HOST_PORT`). 다른 서비스: 9000 beszel, 9001 dozzle, 9996 housekeeping, 9997·9998 finance, 9999 hooni24.com.
- 포트는 기본으로 서버 자신(`127.0.0.1`)에서만 열린다. 서버가 cloudflared 가 넘기는 `cf-connecting-ip` 를 믿고 로그인 시도를
  제한하므로, 같은 망의 다른 기기가 직접 닿지 않게 한 것이다. 다른 기기에서 직접 열어야 하면 `.env` 에 `HOST_BIND=0.0.0.0`.

### 크론에 등록

`~/scripts/check_n_restart.sh`(3분마다)의 끝에 추가한다.

```bash
# recipe (레시피북)
SLACK_WEBHOOK="$SLACK_WEBHOOK_SERVER" bash "$HOME/docker/recipe/image-update.sh"
```

`~/scripts/backup.sh`(매일 03:30)의 끝에 추가한다.

```bash
# recipe (레시피 DB와 사진. 알림은 SERVER 웹훅으로, R2 경로는 자기 것으로 덮어쓴다)
R2_PREFIX=backup/recipe.hooni24.com/ SLACK_WEBHOOK="$SLACK_WEBHOOK_SERVER" bash ~/docker/recipe/backup.sh
```

### 외부 공개(Cloudflare Tunnel)

Cloudflare Zero Trust → Networks → Tunnels → 이 서버의 터널 → Public Hostname 추가:

| 항목 | 값 |
|---|---|
| Subdomain / Domain | `recipe` / `hooni24.com` |
| Service | `HTTP` · `localhost:9995` |

DNS(CNAME)는 대시보드가 자동으로 만든다. 공개한 뒤 `https://recipe.hooni24.com` 에서 로그인이 되는지(쿠키 `Secure`)와
다른 기기에서 `127.0.0.1` 이 아닌 주소로 9995 포트에 닿지 않는지 확인한다.

## 클로드 앱 커넥터(MCP)

서버의 `~/docker/recipe/.env`에 키를 넣고 다시 띄운다.

```bash
cd ~/docker/recipe
echo "MCP_API_KEY=$(openssl rand -hex 32)" >> .env
docker compose up -d
```

클로드(claude.ai) 설정 → 커넥터 → 커스텀 커넥터 추가(웹 브라우저에서):

| 항목 | 값 |
|---|---|
| URL | `https://recipe.hooni24.com/mcp` |
| 인증 | 로그인 없음(No sign-in). OAuth 칸은 비운다 |
| Request headers | `X-API-Key`: `<MCP_API_KEY 값>` (`Bearer ` 없이) |

"로그인을 시작할 수 없다"는 문구가 나오면 키가 전달되지 않았거나 틀린 것이다. 커넥터를 지우고 헤더를 다시 넣는다.

키가 새면 `.env`의 값을 바꾸고 `docker compose up -d` 한 뒤 커넥터의 헤더도 바꾼다.

## 확인

- Actions 의 test → publish 가 초록색(`gh run watch`).
- 몇 분 뒤 Slack "배포 완료".
- 로그: `~/docker/recipe/shlog/update-YYYY-MM-DD.log`, 컨테이너 로그는 도즐.

## 백업과 복원

- 매일 03:30 `backup.sh` 가 서비스를 멈추지 않고 DB를 스냅샷(`VACUUM INTO`, 무결성 검사)하고 사진과 함께
  `data/backups/recipe-daily-*.tar.gz` 로 저장한다(30일 보관). R2 키(`~/scripts/r2.env`)가 있으면 오프사이트에도 올린다.
- 수동 백업: `cd ~/docker/recipe && bash backup.sh manual` (자동으로 지우지 않는다).
- 복원(서비스를 멈추고, 현재 데이터는 따로 보관):

```bash
cd ~/docker/recipe
docker compose stop recipe
mkdir -p data.old && mv data/recipes.db* data/uploads data.old/ 2>/dev/null
tar -xzf data/backups/recipe-daily-<날짜>.tar.gz -C data
docker compose up -d recipe
```

## 롤백

`IMAGE_TAG=<이전 커밋 sha> docker compose up -d` 로 이전 이미지를 고정한다. 이 동안 image-update.sh 가 `latest` 로 덮어쓰므로
`check_n_restart.sh` 의 recipe 줄을 잠시 주석 처리한다. 고친 뒤 주석을 풀고 `docker compose up -d`.

# 우리집 레시피 (recipe.hooni24.com)

가족이 함께 쓰는 레시피북. 요리하기 전에 폰으로 꺼내 보는 용도다.

- 보기는 누구나, 올리기·고치기·지우기는 가족 공용 비밀번호로 로그인한 사람만 할 수 있다.
- 폰 홈 화면에 앱처럼 추가해 쓸 수 있고(PWA), 한 번 본 레시피는 와이파이가 불안정해도 열린다.
- 요리 화면: 큰 글씨, 재료·순서 체크, 화면 꺼짐 방지.
- 사진은 폰에서 긴 변 1600px로 줄여 올린다(장당 5MB, 레시피당 10장, JPEG).
- Node 서버 1개 + SQLite + 순수 HTML/JS. npm 의존성이 없고 빌드도 없다.

설계와 계획은 `docs/superpowers/`에, 디자인 시안은 `docs/design/mock/`에 있다.

## 실행

### 로컬(개발)

Node 26이 필요하다(`.node-version`).

```bash
PASSWORD=가족비밀번호 SESSION_SECRET=$(openssl rand -hex 32) node server.js
# http://localhost:3000
```

### 서버(도커)

main에 병합하면 GitHub Actions가 테스트 후 이미지를 `ghcr.io/hooni24/recipe:latest`로 올리고, 서버 크론이 받아 재기동한다.
운영 구성(compose, 갱신·백업 스크립트, cloudflared 연결)은 [deploy/README.md](deploy/README.md)를 본다.
상시 서비스는 반드시 `docker compose up -d`로 띄운다(도즐 알림 대상이 된다).

컨테이너는 호스트의 `127.0.0.1:HOST_PORT`(기본 9995)로만 열린다. 로그인 시도 제한이 cloudflared가 넘기는
`cf-connecting-ip` 헤더를 믿기 때문에, 같은 망의 다른 기기가 이 포트에 직접 닿지 못하게 한 것이다.

## 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `PASSWORD` | 예 | 가족 공용 비밀번호 |
| `SESSION_SECRET` | 예 | 로그인 쿠키 서명용 비밀값, 32자 이상(`openssl rand -hex 32`). 바꾸면 모든 가족의 로그인이 풀린다 |
| `MCP_API_KEY` | 아니오 | 클로드 앱용 MCP 키, 32자 이상. 비우면 `/mcp`가 꺼진다 |
| `PUBLIC_URL` | 아니오 | MCP가 알려 주는 수정 화면 주소의 앞부분, 기본 `https://recipe.hooni24.com` |
| `PORT` | 아니오 | 서버 포트, 기본 3000 |
| `DATA_DIR` | 아니오 | 데이터 폴더, 기본 `./data` (도커에서는 `/app/data`) |
| `HOST_PORT` | 아니오 | compose가 호스트에 여는 포트, 기본 9995 |
| `HOST_BIND` | 아니오 | compose가 포트를 여는 주소, 기본 `127.0.0.1` |

## 클로드 앱에서 등록하기

`MCP_API_KEY`를 설정하면 `/mcp`에 원격 MCP가 열린다. 클로드 앱에 커넥터를 붙이고(방법은 [deploy/README.md](deploy/README.md))
카톡 글, 블로그 링크, 유튜브 링크를 보내면 클로드가 정리해 보여 주고 확인받은 뒤 등록한다.

- 할 수 있는 것: 검색·조회·등록·고치기, 유튜브 설명글·자막 가져오기.
- 못 하는 것: 삭제, 사진 올리기(앱에서 한다), 유튜브 영상 화면·댓글 읽기.
- 자막은 비공식 방식으로 받아서 유튜브가 바꾸거나 막으면 설명글만 온다. 자동 생성 자막은 분량이 틀릴 수 있으니 확인한다.

## 데이터와 백업

데이터는 `data/` 폴더 하나에 있다.

- `data/recipes.db`: 레시피(SQLite)
- `data/uploads/`: 사진 파일

백업은 서버에서 `backup.sh`가 매일 자동으로 한다(WAL 모드라 파일을 그냥 복사하면 안전하지 않다). 방법과 복원은 [deploy/README.md](deploy/README.md).

## 폰에 설치하기

- 안드로이드(크롬): 메뉴 → "홈 화면에 추가" 또는 "앱 설치".
- 아이폰(사파리): 공유 버튼 → "홈 화면에 추가".

## 사진 올릴 때

레시피 고치기 화면의 "사진 추가"로 올린다. 첫 번째 사진이 목록의 대표 사진이 된다.
사진이 아닌 파일은 올릴 수 없고, 실패한 파일은 이름과 이유가 화면에 표시된다.

## 화면 파일을 바꿔 배포할 때

`public/sw.js`의 `CACHE = "recipe-v1"` 숫자를 올린다. 올리지 않아도 새 화면은 다음 방문부터 보이지만,
올리면 옛 캐시가 바로 지워진다. 새 모듈 파일을 `public/js/`에 추가하면 `sw.js`의 `SHELL` 목록에도 넣는다
(`tests/sw.test.js`가 빠뜨림을 잡아 준다).

## 테스트

```bash
node --test tests/                 # 전체
node --test tests/api.test.js      # 일부
```

화면은 자동 테스트 없이 폰 크기(390×844)에서 직접 확인한다.

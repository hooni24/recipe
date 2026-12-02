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

```bash
cp .env.example .env     # PASSWORD, SESSION_SECRET을 채운다
mkdir -p data            # 데이터 폴더를 미리 만들어 둔다(소유자 맞추기)
docker compose up -d --build
```

상시 서비스는 반드시 `docker compose up -d`로 띄운다(도즐 알림 대상이 된다).
컨테이너는 호스트의 `127.0.0.1:HOST_PORT`(기본 9995)로만 열린다. 로그인 시도 제한이 cloudflared가 넘기는
`cf-connecting-ip` 헤더를 믿기 때문에, 같은 망의 다른 기기가 이 포트에 직접 닿지 못하게 한 것이다.
cloudflared가 컨테이너라 127.0.0.1로 닿지 않으면 `.env`에 `HOST_BIND=0.0.0.0`을 넣되, 그러면 집 와이파이·테일스케일에서
이 포트로 직접 접속할 수 있다는 점을 알고 쓴다. 외부 공개는 서버에 이미 있는
cloudflared의 공개 호스트 이름(`recipe.hooni24.com`)이 이 포트를 가리키게 직접 설정한다.
호스트 포트가 다른 서비스와 겹치지 않는지는 배포할 때 확인한다.

## 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `PASSWORD` | 예 | 가족 공용 비밀번호 |
| `SESSION_SECRET` | 예 | 로그인 쿠키 서명용 비밀값, 32자 이상(`openssl rand -hex 32`). 바꾸면 모든 가족의 로그인이 풀린다 |
| `PORT` | 아니오 | 서버 포트, 기본 3000 |
| `DATA_DIR` | 아니오 | 데이터 폴더, 기본 `./data` (도커에서는 `/app/data`) |
| `HOST_PORT` | 아니오 | compose가 호스트에 여는 포트, 기본 9995 |
| `HOST_BIND` | 아니오 | compose가 포트를 여는 주소, 기본 `127.0.0.1` |

## 데이터와 백업

데이터는 `data/` 폴더 하나에 있다.

- `data/recipes.db`: 레시피(SQLite)
- `data/uploads/`: 사진 파일

백업은 서버를 잠깐 멈추거나(`docker compose stop`) 조용한 때에 `data/` 폴더를 통째로 복사하면 된다.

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

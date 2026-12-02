# 가족 레시피북 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 가족이 폰으로 함께 쓰는 레시피 사이트(보기는 공개, 쓰기는 가족 로그인)를 Node 서버 1개와 순수 HTML/JS로 만든다.

**Architecture:** `node:http` 서버가 JSON API, 업로드 사진, 정적 화면을 모두 서빙한다. 데이터는 `node:sqlite` 파일 하나와 `data/uploads/`에 둔다. 화면은 빌드 없는 ES 모듈 SPA(해시 라우팅)에 서비스 워커를 붙인 PWA다.

**Tech Stack:** Node 26(`.node-version`), `node:sqlite`, `node:test`, 순수 HTML/CSS/JS, Docker compose. npm 의존성 0개.

**Spec:** `docs/superpowers/specs/2026-12-02-recipe-design.md` (시각 기준: `docs/design/mock/c2/index.html`, `docs/design/mock/app.css`, `docs/design/mock/app.js`)

## Global Constraints

- npm 의존성 0개. 빌드 도구·프레임워크·별도 DB 서버 금지(스펙 안티골).
- 쓰기 API(등록·수정·삭제·업로드)는 로그인 쿠키 필수, 읽기 API와 사진은 공개.
- 쿠키: 서명된 `HttpOnly`, `SameSite=Lax`, 1년(`Max-Age=31536000`). `Secure`는 요청이 `x-forwarded-proto: https`이거나 `secureCookie` 옵션일 때 붙인다(제 판단: http 개발 서버에서도 로그인되게).
- 로그인 실패 5회/10분/IP를 넘으면 429. IP는 `cf-connecting-ip` 헤더가 있으면 그 값, 없으면 소켓 주소(제 판단: cloudflared 뒤).
- 사진: JPEG만(매직 바이트 `FF D8 FF` 검사), 장당 5MB(`5*1024*1024`), 레시피당 10장, 파일명은 `randomUUID()+".jpg"`. 브라우저가 긴 변 1600px로 줄인 JPEG를 올린다.
- 삭제는 완전 삭제(레시피 삭제 시 사진 파일도 삭제). 작성자·수정 기록 없음.
- 재료 한 줄 형식(제 판단): `이름 | 양`, `## 소제목`은 그룹 제목, `|` 없으면 이름만.
- 입력 한도: 제목 1~80자, 설명 ≤200, 분량·시간 ≤20, 이모지 ≤8(기본 `🍽️`), 태그 ≤10개(각 ≤20), 재료 ≤100줄(각 ≤100), 순서 ≤50단계(각 ≤500), 출처 URL은 `http(s)://` ≤300 또는 빈 값, 메모 ≤500. JSON 본문 ≤100KB.
- 한국어 오류 메시지(요청 오류는 이유가 보이게). 코드 주석·README·커밋 메시지는 한국어, 변수·함수명은 영어. 커밋 메시지 끝에 저장소 규칙의 `Co-Authored-By`와 `Claude-Session` 줄을 붙인다.
- 화면 디자인은 시안 C 컴팩트를 따른다: Pretendard, 포인트 `#3182F6`, 요리 화면 글씨 20px 이상. 글꼴은 `public/fonts/`에 직접 넣는다(CDN 금지).
- 작업은 새 git 워크트리에서 한다(herdr 스페이스는 열지 않는다). 작업 중에는 바뀐 부분의 테스트만 돌리고, 이 저장소에는 배포 전 CI가 없으므로 Task 13에서 로컬 전체 테스트를 한 번 돌린다. 임시 확인 서버는 10000~10005 포트 중 빈 곳에 띄운다.

## Review Focus

- 비밀번호를 5번 틀린 뒤 6번째 시도는 맞는 비밀번호여도 429이고 쿠키를 주지 않는다(Task 6).
- `/uploads/../data/recipes.db`, `/uploads/%2e%2e/x` 같은 경로 조작은 파일을 읽지 못하고 404다(Task 5, 7).
- 제목·재료에 `<script>`, `"`, `&`가 있어도 화면에 글자 그대로 보이고 실행되지 않는다(Task 9).
- 확장자만 `.jpg`인 PNG, 5MB 초과, 11번째 사진은 거부되고 디스크에 파일이 남지 않는다(Task 4, 7).
- 없는 id 조회·수정·삭제는 404, 깨진 JSON 본문은 400이며 서버는 500으로 죽지 않는다(Task 6).

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `server.js` | 환경변수 읽기, DB·폴더 준비, `createApp`으로 서버 시작 |
| `src/validate.js` | 레시피 입력 검증과 정규화 |
| `src/db.js` | SQLite 열기와 레시피·사진 저장소 함수 |
| `src/auth.js` | 세션 토큰 서명·검증, 로그인 시도 제한 |
| `src/photos.js` | JPEG 검사, 사진 파일 저장·삭제 |
| `src/static.js` | 경로 조작에 안전한 정적 파일 응답 |
| `src/app.js` | `createApp`: 라우팅과 API |
| `public/index.html`, `public/app.css` | 화면 틀과 스타일 |
| `public/js/lib.js` | 화면용 순수 함수(검색·파싱·이스케이프) |
| `public/js/api.js` | fetch 래퍼 |
| `public/js/main.js` | 라우터, 전역 상태, 토스트 |
| `public/js/{list,detail,cook,form}.js` | 화면별 렌더링 |
| `public/js/photo.js` | 사진 줄이기 |
| `public/sw.js`, `public/manifest.webmanifest`, `public/icons/`, `public/fonts/` | PWA |
| `tests/*.test.js` | `node:test` 테스트 |
| `Dockerfile`, `docker-compose.yml`, `.env.example`, `README.md` | 배포 |

---

### Task 1: 프로젝트 골격과 입력 검증

**Files:**
- Create: `package.json`(`"type":"module"`, scripts `test`: `node --test tests/`, `start`: `node server.js`), `.node-version`(`26`), `src/validate.js`, `tests/validate.test.js`

**Interfaces:**
- Produces: `validateRecipe(input: unknown): {ok: true, value: RecipeInput} | {ok: false, error: string}`.
  `RecipeInput = {title, description, servings, time, emoji, tags: string[], ingredients: string[], steps: string[], sourceUrl, note}`. 문자열은 앞뒤 공백을 자르고, 배열 줄은 빈 줄을 버린다. 빠진 선택 필드는 빈 문자열·빈 배열·`🍽️`로 채운다.

- [ ] **Step 1: 실패하는 테스트 작성** (`tests/validate.test.js`)
  - `제목이 없으면 오류`: `validateRecipe({})` → `ok:false`, `error`에 `제목` 포함.
  - `제목 81자는 오류, 80자는 통과`.
  - `최소 입력은 기본값을 채운다`: `{title:" 김치찜 "}` → `value.title==="김치찜"`, `value.emoji==="🍽️"`, `value.tags` 빈 배열.
  - `재료의 빈 줄은 버리고 ## 줄은 유지`: `ingredients:["## 양념","", "고춧가루 | 1큰술"]` → 길이 2.
  - `출처 URL은 http(s)만`: `javascript:alert(1)`은 오류, `https://a.com/x`는 통과.
  - `태그 11개는 오류`, `순서 51단계는 오류`, `객체가 아닌 입력(null, 문자열)은 오류`.
  - `<script>` 제목은 그대로 통과한다(저장은 원문, 이스케이프는 화면 책임).
- [ ] **Step 2: 실패 확인** — `node --test tests/validate.test.js` → FAIL(모듈 없음).
- [ ] **Step 3: `validateRecipe` 구현** (`src/validate.js`, Global Constraints의 한도 사용).
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS.
- [ ] **Step 5: 커밋** — `git add package.json .node-version src/validate.js tests/validate.test.js` / "프로젝트 골격과 레시피 입력 검증 추가".

### Task 2: DB 저장소

**Files:**
- Create: `src/db.js`, `tests/db.test.js`

**Interfaces:**
- Consumes: Task 1의 `RecipeInput`.
- Produces (`db`는 `openDb`가 돌려주는 `DatabaseSync`):
  - `openDb(path: string): DatabaseSync` — 테이블 생성, `PRAGMA foreign_keys=ON`, 파일 DB면 WAL.
  - `listRecipes(db): Recipe[]` (최근 수정 순), `getRecipe(db, id: number): Recipe | null`
  - `createRecipe(db, input: RecipeInput): Recipe`, `updateRecipe(db, id, input): Recipe | null`
  - `deleteRecipe(db, id): string[] | null` — 지워진 사진의 파일명 목록, 없으면 `null`
  - `addPhoto(db, recipeId, filename: string): {id, url} | null`, `countPhotos(db, recipeId): number`, `removePhoto(db, recipeId, photoId): string | null` — 파일명 또는 `null`
  - `Recipe = RecipeInput & {id, createdAt, updatedAt, photos: {id: number, url: string}[]}`, `url`은 `/uploads/<filename>`, 사진은 올린 순서.

- [ ] **Step 1: 실패하는 테스트 작성** (`:memory:` DB)
  - `만들고 다시 읽으면 같다`(배열·이모지·한글 포함), `수정하면 updatedAt이 바뀌고 createdAt은 그대로`.
  - `없는 id는 getRecipe/updateRecipe가 null, deleteRecipe가 null`.
  - `삭제하면 사진 행도 같이 지워지고 파일명 목록을 돌려준다`.
  - `사진은 올린 순서대로 photos에 나오고 removePhoto가 파일명을 돌려준다`, `다른 레시피의 photoId는 지우지 못한다`(null).
  - `사진이 없는 레시피도 listRecipes에서 photos가 빈 배열`.
- [ ] **Step 2: 실패 확인** — `node --test tests/db.test.js`.
- [ ] **Step 3: 구현** — 테이블 `recipes`(배열 필드는 JSON 텍스트), `photos(id, recipe_id references recipes on delete cascade, filename, position)`. 시각은 ISO 문자열.
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 커밋** — "SQLite 저장소 추가".

### Task 3: 세션과 로그인 시도 제한

**Files:**
- Create: `src/auth.js`, `tests/auth.test.js`

**Interfaces:**
- Produces:
  - `signSession(secret: string, nowMs: number, ttlMs = 31536000000): string` — `<만료ms>.<hmac-sha256 hex>`
  - `verifySession(secret: string, token: string | undefined, nowMs: number): boolean`
  - `safeEqual(a: string, b: string): boolean` — 길이가 달라도 예외 없이 상수 시간 비교
  - `createRateLimiter({max = 5, windowMs = 600000, now = Date.now}): {blocked(key): boolean, recordFailure(key): void, clear(key): void}`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `서명한 토큰은 검증 통과`, `만료 후에는 실패`, `다른 secret이면 실패`, `뒤섞인·빈·undefined 토큰은 예외 없이 false`, `만료 숫자를 바꾼 토큰은 실패`.
  - `safeEqual('a','ab')`는 false(예외 없음).
  - `실패 5번까지는 blocked가 false, 5번째 기록 뒤 true`, `windowMs가 지나면 풀린다`(가짜 `now`), `clear 후 풀린다`, `키가 다르면 서로 영향 없음`.
- [ ] **Step 2: 실패 확인** — `node --test tests/auth.test.js`.
- [ ] **Step 3: 구현** — `node:crypto`의 `createHmac`, `timingSafeEqual`.
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 커밋** — "세션 서명과 로그인 시도 제한 추가".

### Task 4: 사진 저장

**Files:**
- Create: `src/photos.js`, `tests/photos.test.js`

**Interfaces:**
- Produces: `MAX_PHOTO_BYTES = 5*1024*1024`, `MAX_PHOTOS_PER_RECIPE = 10`, `isJpeg(buf: Buffer): boolean`, `savePhoto(uploadDir: string, buf: Buffer): Promise<string>`(저장한 파일명), `deletePhotoFiles(uploadDir: string, filenames: string[]): Promise<void>`(없는 파일은 무시)

- [ ] **Step 1: 실패하는 테스트 작성** (`mkdtemp` 폴더)
  - `isJpeg`: `FF D8 FF E0...` true, PNG 시그니처 false, 빈 버퍼 false.
  - `savePhoto`는 `.jpg`로 끝나는 무작위 파일명을 돌려주고 내용이 같다. 같은 버퍼를 두 번 저장하면 다른 파일명.
  - `deletePhotoFiles`는 파일을 지우고, 없는 파일이 섞여도 예외 없음.
- [ ] **Step 2: 실패 확인** — `node --test tests/photos.test.js`.
- [ ] **Step 3: 구현** — 폴더가 없으면 `mkdir -p`. 파일명에 외부 입력을 쓰지 않는다.
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 커밋** — "사진 파일 저장 추가".

### Task 5: 정적 파일 응답

**Files:**
- Create: `src/static.js`, `tests/static.test.js`

**Interfaces:**
- Produces: `serveFile(root: string, urlPath: string, res: ServerResponse, extraHeaders: Record<string,string> = {}): Promise<boolean>` — 보냈으면 `true`, 없거나 root 밖이면 아무것도 쓰지 않고 `false`. `/`는 `index.html`로 본다. 확장자별 Content-Type(html, js, css, json, webmanifest, png, jpg, svg, woff2, ico). URL 디코딩 실패(`%zz`)도 `false`.

- [ ] **Step 1: 실패하는 테스트 작성** (임시 root에 `index.html`, `a.js`, 바깥에 `secret.txt`)
  - `/`는 index.html 내용과 `text/html`, `/a.js`는 `text/javascript`.
  - `/../secret.txt`, `/%2e%2e/secret.txt`, `/a.js%00`, `/%zz`는 모두 `false`.
  - 없는 파일은 `false`, 폴더(`/`가 아닌 디렉터리)는 `false`.
- [ ] **Step 2: 실패 확인** — `node --test tests/static.test.js`.
- [ ] **Step 3: 구현** — 디코딩한 경로를 `path.resolve(root, '.'+p)`로 풀어 `root + sep`로 시작하는지 확인.
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 커밋** — "정적 파일 응답 추가".

### Task 6: API 라우터 — 로그인과 레시피 CRUD

**Files:**
- Create: `src/app.js`, `tests/api.test.js`

**Interfaces:**
- Consumes: Task 1~3의 모든 함수.
- Produces: `createApp({db, uploadDir, publicDir, password, secret, secureCookie = false, now = Date.now}): (req, res) => void`. 이 태스크에서는 아래 라우트만 구현하고 나머지는 404(JSON `{error}`).
  - `GET /api/me` → `{loggedIn: boolean}`
  - `POST /api/login` `{password}` → 200 `{loggedIn:true}` + `Set-Cookie: session=…`, 틀리면 401 `비밀번호가 맞지 않아요.`, 한도 초과 429 `잠시 후 다시 시도해 주세요.`. 맞으면 해당 IP의 실패 기록을 지운다.
  - `POST /api/logout` → 쿠키 삭제(`Max-Age=0`).
  - `GET /api/recipes` → `Recipe[]`, `GET /api/recipes/:id` → `Recipe`
  - `POST /api/recipes` → 201 `Recipe`, `PUT /api/recipes/:id` → `Recipe`, `DELETE /api/recipes/:id` → 204. 세 쓰기 라우트는 쿠키 없으면 401 `가족 로그인이 필요해요.`
  - 오류: 검증 실패 400 `{error}`, 깨진 JSON 400, 없는 id 404 `레시피를 찾을 수 없어요.`, 본문 100KB 초과 413. 어떤 경우에도 500으로 새지 않는다(예외는 잡아 500 `{error}` 한 곳으로).
- 테스트 도우미: `startTestServer(opts?) → {base, close, cookie}` (`:memory:` DB, `mkdtemp` 업로드 폴더, `listen(0)`).

- [ ] **Step 1: 실패하는 테스트 작성**
  - `비로그인으로 POST/PUT/DELETE /api/recipes는 401`, `비로그인 GET은 200`.
  - `맞는 비밀번호는 쿠키를 주고 /api/me가 true`, 쿠키에 `HttpOnly`, `SameSite=Lax`, `Max-Age=31536000` 포함, 평범한 http 요청이면 `Secure` 없음, `x-forwarded-proto: https`면 있음.
  - `틀린 비밀번호는 401, 5번 틀린 뒤 맞는 비밀번호도 429이고 Set-Cookie 없음`(다른 `cf-connecting-ip`는 영향 없음).
  - `만든 레시피를 GET으로 읽으면 같다`, `PUT으로 바꾸면 반영`, `DELETE 후 GET은 404`.
  - `없는 id의 GET/PUT/DELETE는 404`, `제목 없는 POST는 400`, `깨진 JSON은 400`, `위조한 쿠키는 401`.
- [ ] **Step 2: 실패 확인** — `node --test tests/api.test.js`.
- [ ] **Step 3: 구현** — 라우팅은 `method + pathname` 매칭 함수 하나로, JSON 헬퍼(`sendJson`, `readJson(req, limit)`)는 같은 파일에 둔다.
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 커밋** — "로그인과 레시피 API 추가".

### Task 7: API 라우터 — 사진과 정적 파일 연결

**Files:**
- Modify: `src/app.js`
- Modify: `tests/api.test.js`

**Interfaces:**
- Consumes: Task 4의 `isJpeg`, `savePhoto`, `deletePhotoFiles`, 상수들, Task 5의 `serveFile`.
- Produces:
  - `POST /api/recipes/:id/photos` (본문은 `image/jpeg` 바이너리, 로그인 필요) → 201 `{id, url}`. PNG·비JPEG 400 `JPEG 사진만 올릴 수 있어요.`, 5MB 초과 413 `사진은 5MB까지 올릴 수 있어요.`, 11번째 409 `사진은 레시피당 10장까지 올릴 수 있어요.`, 없는 레시피 404. 거부된 요청은 디스크에 파일을 남기지 않는다.
  - `DELETE /api/recipes/:id/photos/:photoId` → 204 + 파일 삭제.
  - `DELETE /api/recipes/:id`는 사진 파일도 지운다.
  - `GET /uploads/<name>` → `uploadDir`에서 `Cache-Control: public, max-age=31536000, immutable`. 그 외 GET은 `publicDir`에서 서빙, 없으면 404.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `JPEG 올리기 → 201, 레시피 GET의 photos에 url, 그 url GET이 같은 바이트`.
  - `PNG 바이트를 image/jpeg로 올리면 400이고 업로드 폴더가 비어 있다`, `5MB+1 바이트는 413`, `10장 뒤 11번째는 409`, `비로그인은 401`.
  - `사진 삭제 후 url GET은 404이고 파일이 없다`, `레시피 삭제 후 업로드 폴더가 비어 있다`.
  - `/uploads/../x`, `/uploads/%2e%2e%2fx`, `/..%2fpackage.json`은 404.
  - `GET /`는 `publicDir/index.html` 내용.
- [ ] **Step 2: 실패 확인** — `node --test tests/api.test.js`.
- [ ] **Step 3: 구현** — 본문 읽기는 크기 제한을 넘으면 즉시 중단.
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 커밋** — "사진 업로드와 정적 파일 서빙 추가".

### Task 8: 서버 진입점과 도커

**Files:**
- Create: `server.js`, `Dockerfile`, `docker-compose.yml`, `.env.example`, `.dockerignore`, `tests/server-env.test.js`
- Modify: `.gitignore`(이미 `data/`, `.env` 포함)

**Interfaces:**
- Produces: `loadConfig(env: NodeJS.ProcessEnv): {port, dataDir, password, secret}`를 `server.js`에서 export하고, 직접 실행할 때만 서버를 띄운다(`import.meta.url` 비교). 환경변수 `PASSWORD`, `SESSION_SECRET`(32자 이상) 필수, `PORT` 기본 3000, `DATA_DIR` 기본 `./data`. 빠지면 한국어 메시지로 던진다.

- [ ] **Step 1: 실패하는 테스트 작성** (`tests/server-env.test.js`)
  - `PASSWORD 없으면 오류`, `SESSION_SECRET이 31자면 오류`, `기본값 port=3000`.
- [ ] **Step 2: 실패 확인** — `node --test tests/server-env.test.js`.
- [ ] **Step 3: 구현** — 시작 시 `DATA_DIR`와 `uploads/` 폴더를 만들고 `0.0.0.0`에 바인딩. `SIGTERM`에서 DB를 닫고 종료.
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: 도커 파일 작성** — `Dockerfile`은 `node:26-alpine`, 비root 사용자, 소스 복사 후 `node server.js`. `docker-compose.yml`은 `app`(`./data:/app/data` 볼륨, `env_file: .env`, `restart: unless-stopped`, `TZ: Asia/Seoul`, 호스트에는 `127.0.0.1:3000`만 노출)과 `cloudflared`(`CLOUDFLARE_TUNNEL_TOKEN`, `tunnel run`) 두 서비스. 도커 알림 규칙상 상시 서비스는 반드시 compose로 띄운다.
- [ ] **Step 6: 확인** — `docker compose config`가 오류 없이 출력, `docker build -t recipe-test .`가 성공, `docker run --rm -d -p 10001:3000 -e PASSWORD=t -e SESSION_SECRET=<32자> --name recipe-smoke recipe-test` 후 `curl -s localhost:10001/api/recipes`가 `[]`, 확인 뒤 `docker stop recipe-smoke`(`--rm`이라 자동 삭제).
- [ ] **Step 7: 커밋** — "서버 진입점과 도커 구성 추가".

### Task 9: 화면 기반과 목록

**Files:**
- Create: `public/index.html`, `public/app.css`(시안 `app.css`와 `c2/index.html`의 `<style>`을 합쳐 이식, Pretendard는 Task 12 전까지 CDN 허용), `public/js/lib.js`, `public/js/api.js`, `public/js/main.js`, `public/js/list.js`, `tests/lib.test.js`

**Interfaces:**
- Produces (`lib.js`):
  - `escapeHtml(s: unknown): string` — `& < > " '` 처리
  - `parseIngredientLine(line: string): {group: string} | {name: string, amount: string}`
  - `filterRecipes(recipes: Recipe[], tag: string, query: string): Recipe[]` — `tag==="전체"`면 태그 무시, 쿼리는 제목·재료 이름·태그에서 부분 일치, 공백만 있는 쿼리는 무시
  - `collectTags(recipes: Recipe[]): string[]` — 중복 없이 등장 순
  - `linesToArray(text: string): string[]`, `arrayToLines(lines: string[]): string`
- Produces (`api.js`): `class ApiError extends Error {status}`, `api = {me(), login(password), logout(), listRecipes(), saveRecipe(id: number|null, input), deleteRecipe(id), uploadPhoto(id, blob), deletePhoto(id, photoId)}` — 실패 시 서버의 `error` 메시지로 `ApiError`를 던진다.
- Produces (뷰 규약): 각 뷰는 `show(root: HTMLElement, ctx: Ctx, params?: object): void`. `Ctx = {recipes: Recipe[], loggedIn: boolean, go(hash: string): void, toast(msg: string): void, reload(): Promise<void>, setLoggedIn(v: boolean): void}`. `main.js`가 해시 `#/`, `#/r/:id`, `#/cook/:id`, `#/new`, `#/edit/:id`를 각 뷰로 보낸다(없는 id는 목록으로).

- [ ] **Step 1: 실패하는 테스트 작성** (`tests/lib.test.js`)
  - `escapeHtml('<script>"&\'')` → `&lt;script&gt;&quot;&amp;&#39;`.
  - `parseIngredientLine('## 양념')` → `{group:'양념'}`, `'묵은지 | 1/2포기'` → `{name:'묵은지', amount:'1/2포기'}`, `'소금'` → `{name:'소금', amount:''}`, `'a | b | c'` → 첫 `|` 기준(`amount:'b | c'`).
  - `filterRecipes`: 태그만, 쿼리만(재료 `묵은지`로 김치찜 찾기), 둘 다, 공백 쿼리, 결과 없음.
  - `linesToArray('a\n\n b \n')` → `['a','b']`, `arrayToLines`는 그 역.
- [ ] **Step 2: 실패 확인** — `node --test tests/lib.test.js`.
- [ ] **Step 3: `lib.js` 구현**, 이어서 나머지 파일 작성. 목록 화면은 시안 c2와 같다: 제목+사람 아이콘 한 줄, 검색창, 태그 칩, "전체 N개", 썸네일 54px 행(대표 사진이 있으면 사진, 없으면 이모지 파스텔 타일 — 색은 id로 고르는 6색 팔레트). 빈 결과는 "찾는 레시피가 없어요. 다른 재료로 찾아 보세요.". 모든 사용자 입력은 `escapeHtml`을 거쳐 `innerHTML`에 넣는다.
- [ ] **Step 4: 통과 확인** — `node --test tests/lib.test.js` → PASS.
- [ ] **Step 5: 브라우저 확인** — `PASSWORD=test SESSION_SECRET=<32자> DATA_DIR=<scratchpad>/data PORT=10000 node server.js`를 띄우고(포트 사용 여부 먼저 확인), Playwright로 390×844에서 `http://127.0.0.1:10000/`를 연다. 기대: 목록이 시안 c2와 같은 모양이고 콘솔 오류가 없다. `curl`로 로그인해 제목이 `<script>alert(1)</script>`인 레시피를 하나 만든 뒤, 목록에 글자 그대로 보이고 알림창이 뜨지 않는지 확인.
- [ ] **Step 6: 커밋** — "화면 기반과 레시피 목록 추가".

### Task 10: 상세와 요리 화면

**Files:**
- Create: `public/js/detail.js`, `public/js/cook.js`
- Modify: `public/app.css`(필요 시), `public/js/main.js`(라우트 연결)

**Interfaces:**
- Consumes: Task 9의 `lib.js`, 뷰 규약.
- Produces: `detail.show(root, ctx, {id})`, `cook.show(root, ctx, {id})`.

- [ ] **Step 1: 구현** — 상세: 사진 영역(사진이 여러 장이면 가로 스크롤 스냅, 없으면 이모지 타일), 흰 시트, 시간·분량 박스, 재료/순서 탭(탭 전환 시 스크롤 위치 유지), 메모, 출처 링크(`rel="noopener noreferrer"`), 고정 "요리 시작" 버튼. 로그인 상태면 "수정" 버튼. 요리 화면: 재료·순서 체크(체크 상태는 메모리에만 두고 나갔다 와도 유지, 새로고침하면 초기화), 진행 막대, 화면 꺼짐 방지 — `navigator.wakeLock.request('screen')`을 요청하고 `visibilitychange`로 재요청, 화면을 나갈 때 해제. 지원하지 않거나 거부되면 "화면 켜짐" 표시를 숨긴다.
- [ ] **Step 2: 브라우저 확인** (390×844) — 김치찜 상세: 재료 탭 8개, 순서 탭 6개, 메모 표시. 요리 화면: 재료 하나 탭하면 줄이 그어지고, 순서 하나를 체크하면 진행 막대가 1/6만큼 찬다. 상세로 나갔다 다시 들어와도 체크가 남아 있다. 사진 없는 레시피도 깨지지 않는다. 없는 id(`#/r/999`)는 목록으로 돌아간다. 콘솔 오류 없음.
- [ ] **Step 3: 커밋** — "상세와 요리 화면 추가".

### Task 11: 로그인, 등록·수정 폼, 사진 올리기

**Files:**
- Create: `public/js/form.js`, `public/js/photo.js`
- Modify: `public/js/list.js`(로그인 아이콘·`+` 버튼), `public/js/detail.js`(수정·삭제), `public/app.css`

**Interfaces:**
- Produces: `form.show(root, ctx, {id?})`(`#/new`, `#/edit/:id`), `photo.resizeToJpeg(file: File, maxSide = 1600, quality = 0.82): Promise<Blob>`(긴 변을 `maxSide` 이하로 줄여 `image/jpeg`로 인코딩, 작은 사진은 키우지 않음).

- [ ] **Step 1: 구현**
  - 로그인: 목록의 사람 아이콘을 누르면 비밀번호 시트가 열린다. 성공하면 아이콘이 포인트 색으로 바뀌고 `+` 버튼이 나온다. 실패하면 서버 메시지를 그대로 보여 준다. 로그아웃은 같은 아이콘에서 한다.
  - 폼: 제목, 이모지, 설명, 분량, 시간, 태그(쉼표 구분), 재료(한 줄에 하나, placeholder에 `묵은지 | 1/2포기`와 `## 양념` 예시), 순서(한 줄에 하나), 출처 URL, 메모, 사진 추가(여러 장 선택, 기존 사진 삭제 버튼). 저장하면 JSON 저장 후 사진을 한 장씩 올린다. 저장·업로드 실패 시 폼 내용을 지우지 않고 이유를 보여 준다(일부 사진만 실패하면 어느 사진인지 알려 준다). 삭제는 상세의 수정 화면에서 확인 창을 거쳐서만 가능하다.
  - 비로그인으로 `#/new`·`#/edit/:id`에 들어오면 목록으로 보낸다.
- [ ] **Step 2: 브라우저 확인** — (1) 비로그인 목록에 `+`와 수정 버튼이 없다. (2) 틀린 비밀번호는 "비밀번호가 맞지 않아요." 표시. (3) 로그인 후 레시피를 등록하면 목록에 나타나고 재료의 `##` 줄이 소제목으로 보인다. (4) 4000×3000 크기 JPEG를 올리면(Playwright `browser_file_upload`) 서버에 저장된 파일의 긴 변이 1600px 이하이고 상세에 보인다. (5) PNG 파일을 올리면 이유가 보이고 폼 내용이 남아 있다. (6) 레시피를 삭제하면 `data/uploads/`에서 그 사진 파일이 사라진다. 콘솔 오류 없음.
- [ ] **Step 3: 커밋** — "로그인과 등록·수정 폼, 사진 올리기 추가".

### Task 12: PWA와 오프라인

**Files:**
- Create: `public/sw.js`, `public/manifest.webmanifest`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/maskable-512.png`, `public/fonts/`(Pretendard 가변 woff2 서브셋)
- Modify: `public/index.html`(매니페스트·`theme-color`·서비스 워커 등록), `public/app.css`(`@font-face`로 교체, CDN 링크 제거)

**Interfaces:**
- Produces: 서비스 워커 — `CACHE = 'recipe-v1'`에 화면 파일(`/`, `app.css`, `js/*.js`, 폰트, 아이콘)을 미리 담는다. `GET /api/recipes*`는 네트워크 우선·실패 시 캐시, `/uploads/*`는 캐시 우선, 그 외 `/api/*`(로그인·쓰기)는 캐시하지 않는다. 배포마다 `CACHE` 이름을 올려 옛 캐시를 지운다.

- [ ] **Step 1: 구현** — 아이콘은 포인트 블루(`#3182F6`) 배경에 흰색 그릇 모양의 단순한 도형으로 만든다(SVG를 PNG로 내보내기, 마스커블 아이콘은 가장자리 여백 포함). 폰트는 CDN에서 받은 woff2를 `public/fonts/`에 넣고 라이선스 파일(OFL)도 함께 둔다.
- [ ] **Step 2: 브라우저 확인** — 서버를 띄우고 한 번 방문한 뒤 Playwright로 컨텍스트를 오프라인(`context.setOffline(true)`)으로 바꿔 새로고침: 목록과 이미 본 상세가 열린다. 오프라인에서 저장을 시도하면 "연결을 확인해 주세요" 류의 한국어 메시지가 나온다. Lighthouse 대신 `/manifest.webmanifest`가 200이고 아이콘 3개가 200인지 `curl`로 확인. 로그인·쓰기 요청이 캐시에 들어가지 않았는지 `caches` 내용을 `browser_evaluate`로 확인.
- [ ] **Step 3: 커밋** — "PWA와 오프라인 캐시 추가".

### Task 13: 마무리와 전체 검증

**Files:**
- Create: `README.md`
- Modify: 필요 시 앞선 파일

- [ ] **Step 1: README 작성** — 실행 방법(`.env` 만들기, `docker compose up -d`), 환경변수 표, 백업(`data/` 복사), 폰 홈 화면에 추가하는 법, cloudflared 터널 연결은 사용자가 직접 해야 한다는 안내.
- [ ] **Step 2: 전체 테스트 한 번** — `node --test tests/` → 모두 PASS. 배포 전 CI가 없는 저장소이므로 이 한 번이 릴리스 전 전체 검증이다.
- [ ] **Step 3: 최종 폰 크기 점검** — 시안 c2와 나란히 놓고 목록·상세·요리 화면의 여백·글자 크기가 같은지 확인하고, 요리 화면 글씨가 20px 이상인지 `getComputedStyle`로 확인한다.
- [ ] **Step 4: 커밋** — "README 추가와 최종 점검".
- [ ] **Step 5: 마무리** — 임시 서버와 `recipe-test` 이미지를 정리하고, 배포(실제 도메인 연결, 릴리스)는 별도로 사용자 확인을 받는다.

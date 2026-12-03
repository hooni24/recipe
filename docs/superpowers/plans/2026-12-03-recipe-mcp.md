# 레시피 원격 MCP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 클로드 앱이 `/mcp`로 레시피를 검색·조회·등록·고치고 유튜브 설명글을 가져온다.

**Architecture:** `src/youtube.js`(설명글 가져오기), `src/mcp.js`(JSON-RPC와 도구)를 새로 만들고 `src/app.js`가 키 확인 뒤 넘긴다.

**Tech Stack:** Node 26 내장 모듈만, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-03-recipe-mcp-design.md`

## Global Constraints

- npm 의존성 0개, 새 컨테이너 없음.
- 주석·문서·커밋 메시지는 한국어.
- 작업 중에는 영향받는 테스트만 돌린다(전체는 CI).
- 삭제·사진 도구는 만들지 않는다.

## Review Focus

- 유튜브가 아닌 주소(`https://evil.com/watch?v=…`, 내부 주소) → 아무 요청도 하지 않고 오류. (Task 1)
- `update_recipe`에 일부 항목만 보냄 → 나머지가 지워지지 않는다. (Task 2)
- 도구 인자가 없거나 틀린 형(`id: "1"`, 재료가 문자열) → 500이 아니라 읽을 수 있는 도구 오류. (Task 2)
- JSON이 아닌 본문·배열 본문 → JSON-RPC 오류, 서버는 계속 동작. (Task 3)
- `MCP_API_KEY` 미설정 → `/mcp` 404. (Task 3)

### Task 1: 유튜브 설명글

**Files:** Create `src/youtube.js`, Test `tests/youtube.test.js`

**Interfaces:** Produces `videoId(url): string|null`, `fetchYoutubeInfo(url, fetchFn = fetch): Promise<{title, channel, description, url}>` (실패는 한국어 메시지의 `Error`).

- [ ] 실패 테스트: `youtu.be/`, `watch?v=`, `shorts/`, `live/`, `embed/`, `m.youtube.com`에서 ID 추출 / 다른 호스트·`file:`·글자 아닌 값은 `null`이고 `fetchFn` 호출 0번 / 가짜 페이지에서 따옴표·줄바꿈 있는 설명 복원 / 설명 `""`은 그대로 / `videoDetails` 없는 페이지·HTTP 500·fetch 예외는 `Error`
- [ ] `node --test tests/youtube.test.js` 실패 확인
- [ ] 구현: 호스트는 `youtube.com`, `www.`, `m.`, `music.`, `youtu.be`만. 요청 주소는 ID로 새로 만든다. `AbortSignal.timeout(10_000)`
- [ ] 통과 확인, 커밋

### Task 2: MCP 프로토콜과 도구

**Files:** Create `src/mcp.js`, Test `tests/mcp.test.js`

**Interfaces:** Consumes `fetchYoutubeInfo`, `db.js`, `validateRecipe`. Produces `handleMcp(message, {db, publicUrl, fetchFn}): Promise<object|null>` (`null`은 알림 → 202).

- [ ] 실패 테스트: `initialize`(지원 버전은 되돌리고 모르면 `2025-06-18`, `capabilities.tools`, `instructions`) / `ping` / 알림은 `null` / 모르는 메서드 `-32601`, 잘못된 메시지 `-32600`, 모르는 도구 `-32602` / `tools/list` 이름 5개 / 등록 → 결과에 `https://recipe.hooni24.com/#/edit/<id>` / 검색은 제목·재료·태그 / 일부만 고치면 나머지 유지 / 검증 실패·없는 id·`id: "1"`·유튜브 실패는 `isError: true`
- [ ] 실패 확인 → 구현(도구 설명에 spec의 원칙) → 통과 확인, 커밋

### Task 3: 인증과 서버 연결

**Files:** Modify `src/app.js`, `server.js`, `.env.example`, `README.md`, `deploy/README.md`; Test `tests/api-mcp.test.js`, `tests/server-env.test.js`

**Interfaces:** `createApp({..., mcpKey = "", publicUrl = "https://recipe.hooni24.com", fetchFn = fetch})`, `loadConfig` → `{..., mcpKey, publicUrl}`.

- [ ] 실패 테스트: 키 없는 서버는 404 / Bearer와 `X-API-Key`로 200, 틀리면 401 / 연속 5번 실패 뒤 429, 로그인 한도와 별개 / GET은 405 / 알림은 202 / 깨진 JSON은 400 `-32700`, 배열은 `-32600` / `loadConfig`는 32자 미만·`PASSWORD`나 `SESSION_SECRET`과 같은 키를 거부, 비면 `""`
- [ ] 실패 확인 → 구현 → `node --test tests/api-mcp.test.js tests/server-env.test.js tests/api.test.js tests/login-limit.test.js` 통과
- [ ] 문서(환경변수, 커넥터 추가법), 커밋
- [ ] 로컬 서버(임시 데이터)에 Claude Code를 MCP 클라이언트로 붙여 확인

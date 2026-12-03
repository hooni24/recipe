# 유튜브 자막 가져오기 계획

**Goal:** `get_youtube_info`가 자막을 함께 돌려준다.
**Spec:** docs/superpowers/specs/2026-12-03-recipe-youtube-captions-design.md
**실행:** 이 세션에서 직접. 관련 테스트(youtube, mcp, api-mcp)만 돌린다.

## Global Constraints

- npm 의존성 추가 없음. 자막 실패는 `captions: null`이며 설명글 결과는 그대로다.
- 자막 주소는 `https://www.youtube.com/`으로 시작할 때만 요청. 요청마다 시간 제한 10초.

## Review Focus

- 긴 영상: 자막은 30000자에서 자르고 끝에 `…(이하 생략)`.
- 자막의 겹인코딩(`&amp;gt;`, `&amp;#39;`)은 글자로 되돌린다.
- 빈 자막 응답은 `null`.

## Task 1: 자막 가져오기

**Files:** `src/youtube.js`, `src/mcp.js`, `README.md`, `tests/youtube.test.js`

**Produces:** `fetchYoutubeInfo()` 결과에 `captions: { language: string, auto: boolean, text: string } | null`

- [ ] 실패하는 테스트: 선택 순서, 글자 되돌리기, 실패 시 `null`, 외부 주소 미요청, 길이 제한
- [ ] 구현(iOS 클라이언트 `youtubei/v1/player`), 도구 설명·안내문·README 수정
- [ ] 관련 테스트 통과, 실제 영상으로 확인, 커밋

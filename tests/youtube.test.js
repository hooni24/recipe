import { test } from "node:test";
import assert from "node:assert/strict";
import { videoId, fetchYoutubeInfo } from "../src/youtube.js";

const ID = "abcDEF_12-3";
const page = (description) =>
  `<html><script>var x = {"videoDetails":{"videoId":"${ID}","title":${JSON.stringify('김치 "찜"')},` +
  `"lengthSeconds":"10","shortDescription":${JSON.stringify(description)},"author":"집밥"}};</script></html>`;
const ok = (body) => async () => new Response(body, { status: 200 });

test("여러 형태의 유튜브 주소에서 영상 ID를 뽑는다", () => {
  for (const url of [
    `https://youtu.be/${ID}?si=zz`,
    `https://www.youtube.com/watch?v=${ID}&t=3`,
    `https://youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `  http://music.youtube.com/watch?v=${ID}  `,
  ]) assert.equal(videoId(url), ID, url);
});

test("유튜브가 아니면 null이고 요청을 보내지 않는다", async () => {
  let calls = 0;
  const spy = async () => { calls++; return new Response(""); };
  for (const url of [
    `https://evil.com/watch?v=${ID}`, `https://youtube.com.evil.com/watch?v=${ID}`, "http://127.0.0.1:9995/",
    "file:///etc/passwd", "https://www.youtube.com/watch?v=short", "https://www.youtube.com/@channel", "그냥 글", undefined, 12,
  ]) {
    assert.equal(videoId(url), null, String(url));
    await assert.rejects(fetchYoutubeInfo(url, spy), /유튜브/);
  }
  assert.equal(calls, 0);
});

test("제목·채널·설명글을 읽고, 요청 주소는 ID로 새로 만든다", async () => {
  const desc = '재료\n- 묵은지 1/2포기\n"큰술" 2 \\ 끝';
  const asked = [];
  const info = await fetchYoutubeInfo(`https://youtu.be/${ID}?si=zz`, async (u) => {
    asked.push(u);
    return new Response(page(desc));
  });
  assert.equal(asked[0], `https://www.youtube.com/watch?v=${ID}`);
  assert.deepEqual(info, { title: '김치 "찜"', channel: "집밥", description: desc, url: asked[0], captions: null });
});

test("설명글이 비어 있으면 빈 문자열", async () => {
  assert.equal((await fetchYoutubeInfo(`https://youtu.be/${ID}`, ok(page("")))).description, "");
});

test("읽지 못하면 한국어 오류", async () => {
  const url = `https://youtu.be/${ID}`;
  for (const f of [ok("<html>동의 화면</html>"), async () => new Response("x", { status: 500 }), async () => { throw new TypeError("net"); }]) {
    await assert.rejects(fetchYoutubeInfo(url, f), /붙여넣/);
  }
});

const TIMEDTEXT = "https://www.youtube.com/api/timedtext?lang=";
const track = (languageCode, kind, baseUrl = TIMEDTEXT + languageCode + (kind ?? "")) => ({ languageCode, kind, baseUrl });
// 페이지, 플레이어, 자막 요청에 차례로 답하는 가짜 fetch
function youtube(tracks, xml = '<transcript><text start="0" dur="1">물 세 컵</text></transcript>') {
  const asked = [];
  const fetchFn = async (u) => {
    asked.push(u);
    if (u.includes("/watch?")) return new Response(page("설명"));
    if (u.includes("/youtubei/")) {
      return Response.json({ captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } } });
    }
    return new Response(xml);
  };
  return { asked, fetchFn };
}
const info = (fake) => fetchYoutubeInfo(`https://youtu.be/${ID}`, fake.fetchFn);

test("자막은 한국어 수동, 한국어 자동, 첫 번째 순으로 고른다", async () => {
  const cases = [
    [[track("en"), track("ko", "asr"), track("ko")], "ko", false],
    [[track("en"), track("ko", "asr")], "ko", true],
    [[track("ja"), track("en")], "ja", false],
  ];
  for (const [tracks, language, auto] of cases) {
    assert.deepEqual((await info(youtube(tracks))).captions, { language, auto, text: "물 세 컵" });
  }
});

test("자막 줄을 잇고 겹으로 인코딩된 글자를 되돌린다", async () => {
  const xml = '<transcript><text start="0">&amp;gt;&amp;gt; 소금 &amp;#39;약간&amp;#39;</text><text start="1">김치 &amp;amp;\n파</text><text start="2"></text></transcript>';
  assert.equal((await info(youtube([track("ko")], xml))).captions.text, ">> 소금 '약간' 김치 & 파");
});

test("긴 자막은 30000자에서 자른다", async () => {
  const xml = `<transcript><text start="0">${"가".repeat(40000)}</text></transcript>`;
  assert.equal((await info(youtube([track("ko")], xml))).captions.text, "가".repeat(30000) + "…(이하 생략)");
});

test("자막이 없거나 받지 못해도 설명글은 돌려준다", async () => {
  const broken = { fetchFn: async (u) => {
    if (u.includes("/watch?")) return new Response(page("설명"));
    throw new TypeError("net");
  } };
  for (const fake of [broken, youtube([]), youtube([track("ko")], ""), youtube([track("ko")], "<html>차단</html>")]) {
    const result = await info(fake);
    assert.equal(result.description, "설명");
    assert.equal(result.captions, null);
  }
});

test("유튜브가 아닌 자막 주소는 요청하지 않는다", async () => {
  const fake = youtube([track("ko", undefined, "http://127.0.0.1:9995/x")]);
  assert.equal((await info(fake)).captions, null);
  assert.equal(fake.asked.length, 2);
});

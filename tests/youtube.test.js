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
  let asked;
  const info = await fetchYoutubeInfo(`https://youtu.be/${ID}?si=zz`, async (u) => {
    asked = u;
    return new Response(page(desc));
  });
  assert.equal(asked, `https://www.youtube.com/watch?v=${ID}`);
  assert.deepEqual(info, { title: '김치 "찜"', channel: "집밥", description: desc, url: asked });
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

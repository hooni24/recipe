// 유튜브 영상 페이지에서 제목·채널·설명글·자막을 읽는다. 유튜브가 페이지 구조를 바꾸면 이 파일만 깨진다.

const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const ID = /^[\w-]{11}$/;
const PASTE = "설명글 내용을 직접 붙여넣어 주세요.";

export function videoId(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  let id;
  if (url.hostname === "youtu.be") id = url.pathname.split("/")[1];
  else if (HOSTS.has(url.hostname)) {
    id = url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1];
  }
  return id && ID.test(id) ? id : null;
}

// 페이지에 박힌 JSON에서 "key":"..." 문자열 하나를 꺼낸다.
function jsonString(text, key) {
  const m = text.match(new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*")`));
  return m ? JSON.parse(m[1]) : null;
}

// 웹페이지에 있는 자막 주소는 빈 응답이 와서, 모바일 앱(iOS) 클라이언트로 목록을 받는다.
const PLAYER = "https://www.youtube.com/youtubei/v1/player";
const CLIENT = { clientName: "IOS", clientVersion: "20.10.4", deviceModel: "iPhone16,2", hl: "ko" };
const CAPTION_LIMIT = 30_000;
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const decode = (s) =>
  s.replace(/&(#\d+|amp|lt|gt|quot|apos);/g, (m, e) => (e[0] === "#" ? String.fromCodePoint(Number(e.slice(1))) : ENTITIES[e]));

// 자막은 덤이다. 어떤 이유로든 못 받으면 null.
async function fetchCaptions(id, fetchFn) {
  try {
    const player = await fetchFn(PLAYER, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ context: { client: CLIENT }, videoId: id }),
      signal: AbortSignal.timeout(10_000),
    });
    const tracks = (await player.json()).captions.playerCaptionsTracklistRenderer.captionTracks;
    const korean = tracks.filter((t) => t.languageCode === "ko");
    const track = korean.find((t) => t.kind !== "asr") ?? korean[0] ?? tracks[0];
    if (!track.baseUrl.startsWith("https://www.youtube.com/")) return null;
    const res = await fetchFn(track.baseUrl, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    // XML 안의 글은 두 번 인코딩돼 온다(&amp;gt;).
    const text = [...(await res.text()).matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)]
      .map((m) => decode(decode(m[1])))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) return null;
    return {
      language: track.languageCode,
      auto: track.kind === "asr",
      text: text.length > CAPTION_LIMIT ? `${text.slice(0, CAPTION_LIMIT)}…(이하 생략)` : text,
    };
  } catch {
    return null;
  }
}

export async function fetchYoutubeInfo(input, fetchFn = fetch) {
  const id = videoId(input);
  if (!id) throw new Error("유튜브 영상 주소가 아니에요.");
  // 받은 주소를 그대로 요청하지 않는다(서버가 아무 주소나 대신 요청하지 않게).
  const url = `https://www.youtube.com/watch?v=${id}`;
  let html;
  try {
    const res = await fetchFn(url, {
      headers: { "user-agent": "Mozilla/5.0", "accept-language": "ko-KR,ko" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    html = await res.text();
  } catch {
    throw new Error(`유튜브에서 영상 정보를 받지 못했어요. ${PASTE}`);
  }
  const start = html.indexOf('"videoDetails":');
  const details = start < 0 ? "" : html.slice(start);
  const title = jsonString(details, "title");
  const description = jsonString(details, "shortDescription");
  if (title === null || description === null) throw new Error(`영상 설명글을 읽지 못했어요. ${PASTE}`);
  const captions = await fetchCaptions(id, fetchFn);
  return { title, channel: jsonString(details, "author") ?? "", description, url, captions };
}

// 유튜브 영상 페이지에서 제목·채널·설명글을 읽는다. 유튜브가 페이지 구조를 바꾸면 이 파일만 깨진다.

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
  return { title, channel: jsonString(details, "author") ?? "", description, url };
}

// HTTP 라우팅과 API. createApp이 돌려주는 함수를 http.createServer에 그대로 넘긴다.
import {
  addPhoto, countPhotos, createRecipe, deleteRecipe, getRecipe, listRecipes, removePhoto, updateRecipe,
} from "./db.js";
import { createRateLimiter, safeEqual, signSession, verifySession } from "./auth.js";
import { validateRecipe } from "./validate.js";
import { MAX_PHOTO_BYTES, MAX_PHOTOS_PER_RECIPE, deletePhotoFiles, isJpeg, savePhoto } from "./photos.js";
import { serveFile } from "./static.js";
import { handleMcp, rpcError } from "./mcp.js";

const JSON_LIMIT = 100 * 1024;
const YEAR_SECONDS = 365 * 24 * 3600;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function sendEmpty(res, status, headers = {}) {
  res.writeHead(status, headers);
  res.end();
}

// 본문을 limit 바이트까지 읽는다. 넘치면 끝까지 흘려보낸 뒤 413을 던져 연결이 끊기지 않게 한다.
function readBody(req, limit, tooBigMessage = "요청이 너무 커요.") {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooBig = false;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) tooBig = true;
      else chunks.push(chunk);
    });
    req.on("end", () => (tooBig ? reject(new HttpError(413, tooBigMessage)) : resolve(Buffer.concat(chunks))));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req, JSON_LIMIT);
  if (buf.length === 0) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    throw new HttpError(400, "요청 내용을 읽을 수 없어요.");
  }
}

function readCookie(req, name) {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export function createApp({
  db, uploadDir, publicDir, password, secret, secureCookie = false, now = Date.now,
  mcpKey = "", publicUrl = "https://recipe.hooni24.com", fetchFn = fetch,
}) {
  // MCP 키 실패는 로그인 한도와 따로 센다.
  const mcpLimiter = createRateLimiter({ now });
  const limiter = createRateLimiter({ now });
  // IP 헤더를 바꿔 가며(또는 IPv6 주소를 돌려 가며) 한도를 피하는 시도를 막는 전체 한도.
  const globalLimiter = createRateLimiter({ max: 30, now });

  const isLoggedIn = (req) => verifySession(secret, readCookie(req, "session"), now());
  const requireLogin = (req) => {
    if (!isLoggedIn(req)) throw new HttpError(401, "가족 로그인이 필요해요.");
  };
  const clientIp = (req) => String(req.headers["cf-connecting-ip"] ?? req.socket.remoteAddress ?? "unknown");
  const cookieFlags = (req) => {
    const https = secureCookie || String(req.headers["x-forwarded-proto"] ?? "").includes("https");
    return `HttpOnly; SameSite=Lax; Path=/${https ? "; Secure" : ""}`;
  };
  const notFound = () => new HttpError(404, "레시피를 찾을 수 없어요.");

  async function login(req, res) {
    const ip = clientIp(req);
    // 본문을 다 읽은 뒤에 한도를 확인한다. 읽기 전에 확인하면 본문을 늦게 보내는 동시 요청이 한도를 모두 통과한다.
    // 아래 확인·비교·기록은 await 없이 한 번에 끝나야 한다.
    const body = await readJson(req);
    if (limiter.blocked(ip) || globalLimiter.blocked("all")) throw new HttpError(429, "잠시 후 다시 시도해 주세요.");
    const given = body !== null && typeof body === "object" ? body.password : undefined;
    if (typeof given !== "string" || !safeEqual(given, password)) {
      limiter.recordFailure(ip);
      globalLimiter.recordFailure("all");
      throw new HttpError(401, "비밀번호가 맞지 않아요.");
    }
    limiter.clear(ip);
    const token = signSession(secret, now());
    res.setHeader("Set-Cookie", `session=${token}; Max-Age=${YEAR_SECONDS}; ${cookieFlags(req)}`);
    sendJson(res, 200, { loggedIn: true });
  }

  // 원격 MCP. 상태 없이 POST 하나에 JSON 응답 하나를 준다(SSE·세션 없음).
  async function mcp(req, res) {
    const ip = clientIp(req);
    if (mcpLimiter.blocked(ip)) throw new HttpError(429, "잠시 후 다시 시도해 주세요.");
    const bearer = String(req.headers.authorization ?? "").match(/^bearer\s+(.+)$/i)?.[1];
    if (!safeEqual((bearer ?? req.headers["x-api-key"] ?? "").trim(), mcpKey)) {
      mcpLimiter.recordFailure(ip);
      throw new HttpError(401, "인증이 필요해요.");
    }
    mcpLimiter.clear(ip);
    if (req.method !== "POST") {
      req.resume();
      return sendEmpty(res, 405, { Allow: "POST" });
    }
    const body = await readBody(req, JSON_LIMIT);
    let message;
    try {
      message = JSON.parse(body.toString("utf8"));
    } catch {
      return sendJson(res, 400, rpcError(null, -32700, "JSON을 읽을 수 없어요."));
    }
    const out = await handleMcp(message, { db, publicUrl, fetchFn });
    if (out === null) return sendEmpty(res, 202);
    return sendJson(res, out.error?.code === -32600 ? 400 : 200, out);
  }

  async function route(req, res) {
    let pathname;
    try {
      pathname = new URL(req.url, "http://localhost").pathname;
    } catch {
      throw new HttpError(400, "주소가 올바르지 않아요.");
    }
    const { method } = req;

    if (pathname === "/mcp" && mcpKey) return mcp(req, res);
    if (pathname === "/api/me" && method === "GET") return sendJson(res, 200, { loggedIn: isLoggedIn(req) });
    if (pathname === "/api/login" && method === "POST") return login(req, res);
    if (pathname === "/api/logout" && method === "POST") {
      res.setHeader("Set-Cookie", `session=; Max-Age=0; ${cookieFlags(req)}`);
      return sendJson(res, 200, { loggedIn: false });
    }

    if (pathname === "/api/recipes" && method === "GET") return sendJson(res, 200, listRecipes(db));
    if (pathname === "/api/recipes" && method === "POST") {
      requireLogin(req);
      const checked = validateRecipe(await readJson(req));
      if (!checked.ok) throw new HttpError(400, checked.error);
      return sendJson(res, 201, createRecipe(db, checked.value));
    }

    const one = pathname.match(/^\/api\/recipes\/(\d+)$/);
    if (one) {
      const id = Number(one[1]);
      if (method === "GET") {
        const recipe = getRecipe(db, id);
        if (!recipe) throw notFound();
        return sendJson(res, 200, recipe);
      }
      if (method === "PUT") {
        requireLogin(req);
        const checked = validateRecipe(await readJson(req));
        if (!checked.ok) throw new HttpError(400, checked.error);
        const recipe = updateRecipe(db, id, checked.value);
        if (!recipe) throw notFound();
        return sendJson(res, 200, recipe);
      }
      if (method === "DELETE") {
        requireLogin(req);
        const names = deleteRecipe(db, id);
        if (names === null) throw notFound();
        await deletePhotoFiles(uploadDir, names);
        return sendEmpty(res, 204);
      }
    }

    const photos = pathname.match(/^\/api\/recipes\/(\d+)\/photos$/);
    if (photos && method === "POST") {
      const id = Number(photos[1]);
      requireLogin(req);
      if (!getRecipe(db, id)) throw notFound();
      const buf = await readBody(req, MAX_PHOTO_BYTES, "사진은 5MB까지 올릴 수 있어요.");
      if (!isJpeg(buf)) throw new HttpError(400, "JPEG 사진만 올릴 수 있어요.");
      if (countPhotos(db, id) >= MAX_PHOTOS_PER_RECIPE) {
        throw new HttpError(409, `사진은 레시피당 ${MAX_PHOTOS_PER_RECIPE}장까지 올릴 수 있어요.`);
      }
      const filename = await savePhoto(uploadDir, buf);
      const photo = addPhoto(db, id, filename);
      if (!photo) {
        await deletePhotoFiles(uploadDir, [filename]);
        throw notFound();
      }
      return sendJson(res, 201, photo);
    }

    const photo = pathname.match(/^\/api\/recipes\/(\d+)\/photos\/(\d+)$/);
    if (photo && method === "DELETE") {
      requireLogin(req);
      const filename = removePhoto(db, Number(photo[1]), Number(photo[2]));
      if (filename === null) throw new HttpError(404, "사진을 찾을 수 없어요.");
      await deletePhotoFiles(uploadDir, [filename]);
      return sendEmpty(res, 204);
    }

    if (pathname.startsWith("/api/")) throw new HttpError(404, "찾을 수 없어요.");

    if (method === "GET" || method === "HEAD") {
      if (pathname.startsWith("/uploads/")) {
        const sent = await serveFile(uploadDir, pathname.slice("/uploads".length), res, {
          "Cache-Control": "public, max-age=31536000, immutable",
        });
        if (sent) return;
      } else if (await serveFile(publicDir, pathname, res, { "Cache-Control": "no-cache" })) {
        return;
      }
    }

    throw new HttpError(404, "찾을 수 없어요.");
  }

  return async function handler(req, res) {
    try {
      await route(req, res);
    } catch (err) {
      req.resume(); // 읽지 않은 본문이 있으면 흘려보내 연결을 유지한다.
      if (res.headersSent) return res.destroy();
      if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
      console.error(err);
      sendJson(res, 500, { error: "서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요." });
    }
  };
}

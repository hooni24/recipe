// API 테스트 공용 도구. 실제 http 서버를 임시 포트로 띄운다.
import http from "node:http";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.js";
import { createApp } from "../src/app.js";

export const PASSWORD = "family-pw";
export const SECRET = "s".repeat(32);

export async function startTestServer(opts = {}) {
  const db = openDb(":memory:");
  const base = await mkdtemp(join(tmpdir(), "api-"));
  const uploadDir = join(base, "uploads");
  const publicDir = join(base, "public");
  const { mkdir } = await import("node:fs/promises");
  await mkdir(publicDir, { recursive: true });
  await writeFile(join(publicDir, "index.html"), "<h1>레시피</h1>");
  await writeFile(join(base, "secret.txt"), "비밀");
  const server = http.createServer(createApp({ db, uploadDir, publicDir, password: PASSWORD, secret: SECRET, ...opts }));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}`;

  // JSON 요청 도우미. body가 Buffer면 그대로, 객체면 JSON으로 보낸다.
  async function req(path, { method = "GET", body, cookie, headers = {} } = {}) {
    const h = { ...headers };
    let payload = body;
    if (body !== undefined && !Buffer.isBuffer(body) && typeof body !== "string") {
      payload = JSON.stringify(body);
      h["content-type"] = "application/json";
    }
    if (cookie) h.cookie = cookie;
    const res = await fetch(url + path, { method, body: payload, headers: h });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = undefined; }
    return { status: res.status, headers: res.headers, text, json };
  }

  async function login(ip = "1.1.1.1") {
    const res = await req("/api/login", { method: "POST", body: { password: PASSWORD }, headers: { "cf-connecting-ip": ip } });
    const set = res.headers.get("set-cookie");
    return set ? set.split(";")[0] : undefined;
  }

  // fetch가 /../ 를 미리 정리하므로 원시 경로를 그대로 보내는 요청.
  const raw = (path) =>
    new Promise((resolve, reject) => {
      http.get({ host: "127.0.0.1", port, path }, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
      }).on("error", reject);
    });

  return { db, uploadDir, publicDir, url, req, raw, login, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}

export const recipeBody = (over = {}) => ({
  title: "묵은지 김치찜", description: "푹 익힌 찜", servings: "3~4인분", time: "60분", emoji: "🍲",
  tags: ["고기"], ingredients: ["## 본재료", "묵은지 | 1/2포기"], steps: ["끓인다."], sourceUrl: "", note: "", ...over,
});

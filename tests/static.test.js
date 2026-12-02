import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveFile } from "../src/static.js";

let server, port, root;

before(async () => {
  const base = await mkdtemp(join(tmpdir(), "static-"));
  root = join(base, "public");
  await mkdir(join(root, "dir"), { recursive: true });
  await writeFile(join(root, "index.html"), "<h1>hi</h1>");
  await writeFile(join(root, "a.js"), "export {}");
  await writeFile(join(base, "secret.txt"), "비밀");
  server = http.createServer(async (req, res) => {
    const ok = await serveFile(root, req.url.split("?")[0], res, { "X-Test": "1" });
    if (!ok) {
      res.statusCode = 404;
      res.end("nf");
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  port = server.address().port;
});
after(() => server.close());

// fetch는 /../ 를 미리 정리해 버리므로 원시 경로를 그대로 보내는 http.get을 쓴다.
const raw = (path) =>
  new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode, type: res.headers["content-type"], headers: res.headers, body }));
    }).on("error", reject);
  });

test("/ 는 index.html 내용과 text/html, 추가 헤더", async () => {
  const r = await raw("/");
  assert.equal(r.status, 200);
  assert.match(r.type, /^text\/html/);
  assert.equal(r.body, "<h1>hi</h1>");
  assert.equal(r.headers["x-test"], "1");
});

test("/a.js 는 text/javascript", async () => {
  const r = await raw("/a.js");
  assert.equal(r.status, 200);
  assert.match(r.type, /^text\/javascript/);
});

test("경로 조작은 모두 404", async () => {
  for (const p of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/a.js%00", "/%zz", "/dir/../../secret.txt"]) {
    const r = await raw(p);
    assert.equal(r.status, 404, p);
    assert.equal(r.body, "nf", p);
  }
});

test("없는 파일과 폴더는 404", async () => {
  assert.equal((await raw("/nope.js")).status, 404);
  assert.equal((await raw("/dir")).status, 404);
});

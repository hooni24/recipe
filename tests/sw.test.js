import { test } from "node:test";
import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const PUBLIC = new URL("../public/", import.meta.url).pathname;

async function shellList() {
  const src = await readFile(join(PUBLIC, "sw.js"), "utf8");
  const m = src.match(/const SHELL = (\[[\s\S]*?\]);/);
  assert.ok(m, "sw.js에 SHELL 배열이 있어야 해요");
  return JSON.parse(m[1]);
}

test("미리 담는 파일이 모두 실제로 있다", async () => {
  for (const url of await shellList()) {
    if (url === "/") continue;
    await access(join(PUBLIC, url.slice(1))).catch(() => assert.fail(`${url} 파일이 없어요`));
  }
});

test("public/js의 모든 모듈이 미리 담기는 목록에 있다", async () => {
  const shell = await shellList();
  for (const f of await readdir(join(PUBLIC, "js"))) assert.ok(shell.includes(`/js/${f}`), `${f}이(가) SHELL에 빠졌어요`);
});

test("화면 필수 파일(루트, 스타일, 폰트, 아이콘, 매니페스트)이 목록에 있다", async () => {
  const shell = await shellList();
  for (const u of ["/", "/app.css", "/fonts/PretendardVariable.woff2", "/icons/icon-192.png", "/icons/icon-512.png", "/manifest.webmanifest"]) {
    assert.ok(shell.includes(u), u);
  }
});

test("매니페스트: 이름, standalone, 아이콘 3종(192, 512, maskable)", async () => {
  const m = JSON.parse(await readFile(join(PUBLIC, "manifest.webmanifest"), "utf8"));
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, "/");
  assert.equal(m.lang, "ko");
  assert.ok(m.name && m.short_name);
  const sizes = m.icons.map((i) => `${i.sizes}:${i.purpose ?? "any"}`).sort();
  assert.deepEqual(sizes, ["192x192:any", "512x512:any", "512x512:maskable"]);
  for (const i of m.icons) await access(join(PUBLIC, i.src.slice(1))).catch(() => assert.fail(`${i.src} 없음`));
});

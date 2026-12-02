import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { startTestServer, recipeBody } from "./_helpers.js";

let s;
before(async () => { s = await startTestServer(); });
after(() => s.close());

const JPEG = (n = 10) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 1)]);
const files = async () => readdir(s.uploadDir).catch(() => []);
const upload = (id, body, cookie) =>
  s.req(`/api/recipes/${id}/photos`, { method: "POST", body, cookie, headers: { "content-type": "image/jpeg" } });
async function newRecipe(ip) {
  const cookie = await s.login(ip);
  const made = await s.req("/api/recipes", { method: "POST", body: recipeBody(), cookie });
  return { cookie, id: made.json.id };
}

test("JPEG 올리기 → 201, 레시피에 url, 그 url GET이 같은 바이트와 캐시 헤더", async () => {
  const { cookie, id } = await newRecipe("10.0.0.1");
  const bytes = JPEG(100);
  const up = await upload(id, bytes, cookie);
  assert.equal(up.status, 201);
  assert.match(up.json.url, /^\/uploads\/[0-9a-f-]{36}\.jpg$/);
  assert.deepEqual((await s.req(`/api/recipes/${id}`)).json.photos, [up.json]);
  const got = await s.raw(up.json.url);
  assert.equal(got.status, 200);
  assert.deepEqual(got.body, bytes);
  const res = await fetch(s.url + up.json.url);
  assert.match(res.headers.get("cache-control"), /immutable/);
  assert.equal(res.headers.get("content-type"), "image/jpeg");
  await res.arrayBuffer();
});

test("PNG 바이트를 image/jpeg로 올리면 400이고 파일이 남지 않는다", async () => {
  const { cookie, id } = await newRecipe("10.0.0.2");
  const before = (await files()).length;
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const res = await upload(id, png, cookie);
  assert.equal(res.status, 400);
  assert.equal(res.json.error, "JPEG 사진만 올릴 수 있어요.");
  assert.equal((await files()).length, before);
});

test("5MB+1 바이트는 413이고 파일이 남지 않는다", async () => {
  const { cookie, id } = await newRecipe("10.0.0.3");
  const before = (await files()).length;
  const res = await upload(id, JPEG(5 * 1024 * 1024 + 1 - 4), cookie);
  assert.equal(res.status, 413);
  assert.equal(res.json.error, "사진은 5MB까지 올릴 수 있어요.");
  assert.equal((await files()).length, before);
});

test("정확히 5MB는 통과", async () => {
  const { cookie, id } = await newRecipe("10.0.0.4");
  assert.equal((await upload(id, JPEG(5 * 1024 * 1024 - 4), cookie)).status, 201);
});

test("10장 뒤 11번째는 409이고 파일이 늘지 않는다", async () => {
  const { cookie, id } = await newRecipe("10.0.0.5");
  for (let i = 0; i < 10; i++) assert.equal((await upload(id, JPEG(), cookie)).status, 201);
  const before = (await files()).length;
  const res = await upload(id, JPEG(), cookie);
  assert.equal(res.status, 409);
  assert.equal(res.json.error, "사진은 레시피당 10장까지 올릴 수 있어요.");
  assert.equal((await files()).length, before);
});

test("비로그인 업로드는 401, 없는 레시피는 404이고 둘 다 파일이 남지 않는다", async () => {
  const { cookie, id } = await newRecipe("10.0.0.6");
  const before = (await files()).length;
  assert.equal((await upload(id, JPEG())).status, 401);
  assert.equal((await upload(99999, JPEG(), cookie)).status, 404);
  assert.equal((await files()).length, before);
});

test("사진 삭제 후 url GET은 404이고 파일이 없다", async () => {
  const { cookie, id } = await newRecipe("10.0.0.7");
  const up = await upload(id, JPEG(), cookie);
  const name = up.json.url.split("/").pop();
  assert.ok((await files()).includes(name));
  assert.equal((await s.req(`/api/recipes/${id}/photos/${up.json.id}`, { method: "DELETE" })).status, 401);
  const del = await s.req(`/api/recipes/${id}/photos/${up.json.id}`, { method: "DELETE", cookie });
  assert.equal(del.status, 204);
  assert.equal((await s.raw(up.json.url)).status, 404);
  assert.ok(!(await files()).includes(name));
  assert.equal((await s.req(`/api/recipes/${id}/photos/${up.json.id}`, { method: "DELETE", cookie })).status, 404);
});

test("레시피를 삭제하면 그 사진 파일도 사라진다", async () => {
  const { cookie, id } = await newRecipe("10.0.0.8");
  const a = await upload(id, JPEG(), cookie);
  const b = await upload(id, JPEG(), cookie);
  const names = [a, b].map((x) => x.json.url.split("/").pop());
  const mid = await files();
  for (const n of names) assert.ok(mid.includes(n), n);
  await s.req(`/api/recipes/${id}`, { method: "DELETE", cookie });
  const left = await files();
  for (const n of names) assert.ok(!left.includes(n), n);
});

test("경로 조작은 파일을 읽지 못하고 404", async () => {
  for (const p of ["/uploads/../secret.txt", "/uploads/%2e%2e%2fsecret.txt", "/..%2fsecret.txt", "/uploads/..%2f..%2fsecret.txt"]) {
    const r = await s.raw(p);
    assert.equal(r.status, 404, p);
    assert.ok(!r.body.toString().includes("비밀"), p);
  }
});

test("GET / 는 public/index.html", async () => {
  const r = await s.req("/");
  assert.equal(r.status, 200);
  assert.equal(r.text, "<h1>레시피</h1>");
});

test("없는 정적 파일은 404", async () => {
  assert.equal((await s.req("/nope.js")).status, 404);
});

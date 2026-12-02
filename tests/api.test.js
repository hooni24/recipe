import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, recipeBody, PASSWORD } from "./_helpers.js";

let s;
before(async () => { s = await startTestServer(); });
after(() => s.close());

test("비로그인으로 POST/PUT/DELETE /api/recipes는 401, GET은 200", async () => {
  assert.equal((await s.req("/api/recipes", { method: "POST", body: recipeBody() })).status, 401);
  assert.equal((await s.req("/api/recipes/1", { method: "PUT", body: recipeBody() })).status, 401);
  assert.equal((await s.req("/api/recipes/1", { method: "DELETE" })).status, 401);
  const r = await s.req("/api/recipes");
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, []);
  assert.equal((await s.req("/api/recipes", { method: "POST", body: recipeBody() })).json.error, "가족 로그인이 필요해요.");
});

test("맞는 비밀번호는 쿠키를 주고 /api/me가 true", async () => {
  const me0 = await s.req("/api/me");
  assert.deepEqual(me0.json, { loggedIn: false });
  const res = await s.req("/api/login", { method: "POST", body: { password: PASSWORD }, headers: { "cf-connecting-ip": "2.2.2.2" } });
  assert.equal(res.status, 200);
  const set = res.headers.get("set-cookie");
  for (const part of ["HttpOnly", "SameSite=Lax", "Max-Age=31536000", "Path=/"]) assert.ok(set.includes(part), part);
  assert.ok(!set.includes("Secure"));
  const me = await s.req("/api/me", { cookie: set.split(";")[0] });
  assert.deepEqual(me.json, { loggedIn: true });
});

test("x-forwarded-proto: https면 쿠키에 Secure", async () => {
  const res = await s.req("/api/login", {
    method: "POST", body: { password: PASSWORD }, headers: { "x-forwarded-proto": "https", "cf-connecting-ip": "3.3.3.3" },
  });
  assert.ok(res.headers.get("set-cookie").includes("Secure"));
});

test("틀린 비밀번호는 401, 5번 틀린 뒤엔 맞는 비밀번호도 429이고 쿠키 없음", async () => {
  const ip = { "cf-connecting-ip": "9.9.9.9" };
  for (let i = 0; i < 5; i++) {
    const r = await s.req("/api/login", { method: "POST", body: { password: "wrong" }, headers: ip });
    assert.equal(r.status, 401);
    assert.equal(r.json.error, "비밀번호가 맞지 않아요.");
  }
  const blocked = await s.req("/api/login", { method: "POST", body: { password: PASSWORD }, headers: ip });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.json.error, "잠시 후 다시 시도해 주세요.");
  assert.equal(blocked.headers.get("set-cookie"), null);
  // 다른 IP는 영향 없음
  assert.equal((await s.req("/api/login", { method: "POST", body: { password: PASSWORD }, headers: { "cf-connecting-ip": "8.8.8.8" } })).status, 200);
});

test("비밀번호 필드가 없거나 숫자여도 500이 아니라 401", async () => {
  const ip = { "cf-connecting-ip": "7.7.7.7" };
  assert.equal((await s.req("/api/login", { method: "POST", body: {}, headers: ip })).status, 401);
  assert.equal((await s.req("/api/login", { method: "POST", body: { password: 123 }, headers: ip })).status, 401);
});

test("로그아웃은 쿠키를 지운다", async () => {
  const cookie = await s.login("4.4.4.4");
  const res = await s.req("/api/logout", { method: "POST", cookie });
  assert.equal(res.status, 200);
  assert.ok(res.headers.get("set-cookie").includes("Max-Age=0"));
});

test("만든 레시피를 읽으면 같고, 수정·삭제가 반영된다", async () => {
  const cookie = await s.login("5.5.5.5");
  const made = await s.req("/api/recipes", { method: "POST", body: recipeBody(), cookie });
  assert.equal(made.status, 201);
  const id = made.json.id;
  assert.equal(made.json.title, "묵은지 김치찜");
  assert.deepEqual((await s.req(`/api/recipes/${id}`)).json.ingredients, ["## 본재료", "묵은지 | 1/2포기"]);
  assert.ok((await s.req("/api/recipes")).json.some((r) => r.id === id));

  const upd = await s.req(`/api/recipes/${id}`, { method: "PUT", body: recipeBody({ title: "새 제목" }), cookie });
  assert.equal(upd.status, 200);
  assert.equal(upd.json.title, "새 제목");

  assert.equal((await s.req(`/api/recipes/${id}`, { method: "DELETE", cookie })).status, 204);
  assert.equal((await s.req(`/api/recipes/${id}`)).status, 404);
});

test("없는 id의 GET/PUT/DELETE는 404", async () => {
  const cookie = await s.login("6.6.6.6");
  assert.equal((await s.req("/api/recipes/9999")).status, 404);
  const put = await s.req("/api/recipes/9999", { method: "PUT", body: recipeBody(), cookie });
  assert.equal(put.status, 404);
  assert.equal(put.json.error, "레시피를 찾을 수 없어요.");
  assert.equal((await s.req("/api/recipes/9999", { method: "DELETE", cookie })).status, 404);
  assert.equal((await s.req("/api/recipes/abc")).status, 404);
});

test("제목 없는 POST는 400, 깨진 JSON도 400", async () => {
  const cookie = await s.login("6.6.6.7");
  const noTitle = await s.req("/api/recipes", { method: "POST", body: recipeBody({ title: "" }), cookie });
  assert.equal(noTitle.status, 400);
  assert.match(noTitle.json.error, /제목/);
  const broken = await s.req("/api/recipes", { method: "POST", body: "{깨진", cookie, headers: { "content-type": "application/json" } });
  assert.equal(broken.status, 400);
});

test("위조한 쿠키는 401", async () => {
  const res = await s.req("/api/recipes", { method: "POST", body: recipeBody(), cookie: "session=9999999999999.deadbeef" });
  assert.equal(res.status, 401);
});

test("본문이 100KB를 넘으면 413", async () => {
  const cookie = await s.login("6.6.6.8");
  const res = await s.req("/api/recipes", { method: "POST", body: recipeBody({ note: "가".repeat(120000) }), cookie });
  assert.equal(res.status, 413);
});

test("모르는 API 경로는 JSON 404", async () => {
  const res = await s.req("/api/nope");
  assert.equal(res.status, 404);
  assert.ok(res.json.error);
});

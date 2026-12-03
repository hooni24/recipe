import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "../src/mcp.js";
import { getRecipe, openDb } from "../src/db.js";

const setup = (extra = {}) => ({ db: openDb(":memory:"), publicUrl: "https://recipe.hooni24.com", ...extra });
const rpc = (ctx, method, params) => handleMcp({ jsonrpc: "2.0", id: 1, method, params }, ctx);
const call = async (ctx, name, args) => (await rpc(ctx, "tools/call", { name, arguments: args })).result;
const data = (result) => JSON.parse(result.content[0].text);
const full = {
  title: "묵은지 김치찜", description: "푹 익힌 찜", servings: "3~4인분", time: "60분", emoji: "🍲", tags: ["고기"],
  ingredients: ["묵은지 1/2포기", "돼지 앞다리살"], steps: ["끓인다."], sourceUrl: "https://youtu.be/abc", note: "메모",
};

test("initialize는 지원하는 버전을 되돌리고, 모르면 기본 버전", async () => {
  const ctx = setup();
  const a = await rpc(ctx, "initialize", { protocolVersion: "2025-03-26" });
  assert.equal(a.result.protocolVersion, "2025-03-26");
  assert.ok(a.result.capabilities.tools);
  assert.equal(a.result.serverInfo.name, "recipe");
  assert.match(a.result.instructions, /확인/);
  assert.equal((await rpc(ctx, "initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-06-18");
});

test("ping, 알림, 잘못된 요청", async () => {
  const ctx = setup();
  assert.deepEqual((await rpc(ctx, "ping")).result, {});
  assert.equal(await handleMcp({ jsonrpc: "2.0", method: "notifications/initialized" }, ctx), null);
  assert.equal((await rpc(ctx, "resources/list")).error.code, -32601);
  for (const bad of [null, 3, "x", [], {}, { jsonrpc: "2.0", id: 1 }]) {
    assert.equal((await handleMcp(bad, ctx)).error.code, -32600, JSON.stringify(bad));
  }
  assert.equal((await rpc(ctx, "tools/call", { name: "delete_recipe", arguments: {} })).error.code, -32602);
  assert.equal((await rpc(ctx, "tools/call")).error.code, -32602);
});

test("도구는 다섯 개이고 삭제 도구는 없다", async () => {
  const { tools } = (await rpc(setup(), "tools/list")).result;
  assert.deepEqual(tools.map((t) => t.name), ["search_recipes", "get_recipe", "create_recipe", "update_recipe", "get_youtube_info"]);
  for (const t of tools) assert.equal(t.inputSchema.type, "object");
});

test("등록하면 수정 화면 주소를 주고, 검색·조회가 된다", async () => {
  const ctx = setup();
  const made = data(await call(ctx, "create_recipe", full));
  assert.equal(made.editUrl, `https://recipe.hooni24.com/#/edit/${made.recipe.id}`);
  await call(ctx, "create_recipe", { title: "계란말이", tags: ["반찬"], ingredients: ["계란 4개"] });
  const titles = async (query) => data(await call(ctx, "search_recipes", query === undefined ? {} : { query })).map((r) => r.title);
  assert.equal((await titles()).length, 2);
  assert.deepEqual(await titles("김치"), ["묵은지 김치찜"]);
  assert.deepEqual(await titles("계란 4"), ["계란말이"]);
  assert.deepEqual(await titles("반찬"), ["계란말이"]);
  assert.deepEqual(await titles("없는것"), []);
  assert.equal(data(await call(ctx, "get_recipe", { id: made.recipe.id })).title, "묵은지 김치찜");
});

test("일부 항목만 고치면 나머지는 그대로", async () => {
  const ctx = setup();
  const { id } = data(await call(ctx, "create_recipe", full)).recipe;
  const result = await call(ctx, "update_recipe", { id, time: "90분", note: null });
  assert.equal(result.isError, undefined);
  const after = getRecipe(ctx.db, id);
  for (const [key, value] of Object.entries({ ...full, time: "90분" })) assert.deepEqual(after[key], value, key);
});

test("잘못된 인자는 도구 오류로 알린다", async () => {
  const ctx = setup();
  const { id } = data(await call(ctx, "create_recipe", full)).recipe;
  const cases = [
    ["create_recipe", {}, /제목/],
    ["create_recipe", { title: "x", ingredients: "계란" }, /재료/],
    ["create_recipe", undefined, /제목/],
    ["get_recipe", { id: 999 }, /찾을 수 없/],
    ["get_recipe", { id: String(id) }, /id/],
    ["update_recipe", { title: "x" }, /id/],
    ["update_recipe", { id, title: "" }, /제목/],
    ["search_recipes", { query: 3 }, /검색어/],
  ];
  for (const [name, args, message] of cases) {
    const r = await call(ctx, name, args);
    assert.equal(r.isError, true, name);
    assert.match(r.content[0].text, message);
  }
  assert.equal(getRecipe(ctx.db, id).title, full.title);
});

test("유튜브 도구는 정보를 돌려주고, 실패하면 도구 오류", async () => {
  const page = '"videoDetails":{"videoId":"abcDEF_12-3","title":"찜","shortDescription":"재료","author":"집"}';
  const ok = await call(setup({ fetchFn: async () => new Response(page) }), "get_youtube_info", { url: "https://youtu.be/abcDEF_12-3" });
  assert.equal(data(ok).description, "재료");
  const bad = await call(setup(), "get_youtube_info", { url: "https://evil.com/" });
  assert.equal(bad.isError, true);
  assert.match(bad.content[0].text, /유튜브/);
});

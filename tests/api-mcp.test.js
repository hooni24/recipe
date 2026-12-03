import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, PASSWORD } from "./_helpers.js";

const KEY = "m".repeat(40);
let s;
let off;
before(async () => {
  s = await startTestServer({ mcpKey: KEY });
  off = await startTestServer();
});
after(() => Promise.all([s.close(), off.close()]));

const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
const mcp = (body = ping, { ip = "1.1.1.1", headers = { authorization: `Bearer ${KEY}` }, server = s, method = "POST" } = {}) =>
  server.req("/mcp", { method, body: method === "POST" ? body : undefined, headers: { "cf-connecting-ip": ip, ...headers } });

test("MCP_API_KEY가 없으면 /mcp는 404", async () => {
  assert.equal((await mcp(ping, { server: off })).status, 404);
  assert.equal((await mcp(ping, { server: off, headers: { authorization: "Bearer " } })).status, 404);
});

test("Bearer와 X-API-Key는 통과, 없거나 틀리면 401", async () => {
  const ok = await mcp();
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.json, { jsonrpc: "2.0", id: 1, result: {} });
  assert.equal((await mcp(ping, { headers: { "x-api-key": KEY } })).status, 200);
  assert.equal((await mcp(ping, { ip: "2.2.2.2", headers: {} })).status, 401);
  assert.equal((await mcp(ping, { ip: "2.2.2.2", headers: { authorization: `Bearer ${PASSWORD}` } })).status, 401);
});

test("로그인 쿠키만으로는 MCP를 쓸 수 없다", async () => {
  const cookie = await s.login("3.3.3.3");
  assert.equal((await mcp(ping, { ip: "3.3.3.3", headers: { cookie } })).status, 401);
});

test("연속 5번 틀리면 429이고, 로그인 한도와는 별개", async () => {
  const bad = { ip: "9.9.9.9", headers: { "x-api-key": "wrong" } };
  for (let i = 0; i < 5; i++) assert.equal((await mcp(ping, bad)).status, 401);
  assert.equal((await mcp(ping, { ip: "9.9.9.9" })).status, 429);
  assert.ok(await s.login("9.9.9.9"));
  assert.equal((await mcp(ping, { ip: "8.8.8.8" })).status, 200);
});

test("GET·DELETE는 405, 알림은 202", async () => {
  for (const method of ["GET", "DELETE"]) assert.equal((await mcp(undefined, { method })).status, 405);
  const r = await mcp({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(r.status, 202);
  assert.equal(r.text, "");
});

test("깨진 본문은 JSON-RPC 오류이고 서버는 계속 동작한다", async () => {
  const broken = await mcp("{oops");
  assert.equal(broken.status, 400);
  assert.equal(broken.json.error.code, -32700);
  assert.equal((await mcp("")).json.error.code, -32700);
  const batch = await mcp([ping]);
  assert.equal(batch.status, 400);
  assert.equal(batch.json.error.code, -32600);
  assert.equal((await mcp()).status, 200);
});

test("MCP로 등록한 레시피가 공개 API에 보인다", async () => {
  const r = await mcp({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "create_recipe", arguments: { title: "계란말이" } } });
  assert.equal(r.status, 200);
  assert.deepEqual((await s.req("/api/recipes")).json.map((x) => x.title), ["계란말이"]);
});

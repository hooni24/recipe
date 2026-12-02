import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../server.js";

const SECRET = "x".repeat(32);

test("PASSWORD 없으면 오류", () => {
  assert.throws(() => loadConfig({ SESSION_SECRET: SECRET }), /PASSWORD/);
});

test("SESSION_SECRET이 31자면 오류, 32자면 통과", () => {
  assert.throws(() => loadConfig({ PASSWORD: "pw", SESSION_SECRET: "x".repeat(31) }), /SESSION_SECRET/);
  assert.doesNotThrow(() => loadConfig({ PASSWORD: "pw", SESSION_SECRET: SECRET }));
});

test("기본값 port=3000, dataDir=./data", () => {
  const c = loadConfig({ PASSWORD: "pw", SESSION_SECRET: SECRET });
  assert.equal(c.port, 3000);
  assert.equal(c.dataDir, "./data");
  assert.equal(c.password, "pw");
  assert.equal(c.secret, SECRET);
});

test("PORT·DATA_DIR를 읽고, 잘못된 PORT는 오류", () => {
  const c = loadConfig({ PASSWORD: "pw", SESSION_SECRET: SECRET, PORT: "10001", DATA_DIR: "/d" });
  assert.equal(c.port, 10001);
  assert.equal(c.dataDir, "/d");
  assert.throws(() => loadConfig({ PASSWORD: "pw", SESSION_SECRET: SECRET, PORT: "abc" }), /PORT/);
});

test("import만으로는 서버가 뜨지 않는다(이 테스트가 끝나면 프로세스가 종료됨)", () => {
  assert.equal(typeof loadConfig, "function");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { signSession, verifySession, safeEqual, createRateLimiter } from "../src/auth.js";

const SECRET = "s".repeat(32);

test("서명한 토큰은 검증 통과", () => {
  const t = signSession(SECRET, 1000);
  assert.equal(verifySession(SECRET, t, 2000), true);
});

test("만료 후에는 실패", () => {
  const t = signSession(SECRET, 0, 1000);
  assert.equal(verifySession(SECRET, t, 999), true);
  assert.equal(verifySession(SECRET, t, 1001), false);
});

test("다른 secret이면 실패", () => {
  const t = signSession(SECRET, 0);
  assert.equal(verifySession("x".repeat(32), t, 1), false);
});

test("뒤섞인·빈·undefined 토큰은 예외 없이 false", () => {
  for (const t of [undefined, "", "abc", ".", "1.", ".abc", "a.b.c", "NaN.00", "9999999999999.zz"]) {
    assert.equal(verifySession(SECRET, t, 1), false, String(t));
  }
});

test("만료 숫자를 바꾼 토큰은 실패", () => {
  const t = signSession(SECRET, 0, 1000);
  const [, sig] = t.split(".");
  assert.equal(verifySession(SECRET, `99999999999.${sig}`, 1), false);
});

test("safeEqual은 길이가 달라도 예외 없이 false", () => {
  assert.equal(safeEqual("a", "ab"), false);
  assert.equal(safeEqual("ab", "ab"), true);
  assert.equal(safeEqual("가나", "가다"), false);
});

test("실패 5번까지는 허용, 5번째 기록 뒤 차단", () => {
  const rl = createRateLimiter({ max: 5, windowMs: 1000, now: () => 0 });
  for (let i = 0; i < 4; i++) {
    rl.recordFailure("ip");
    assert.equal(rl.blocked("ip"), false);
  }
  rl.recordFailure("ip");
  assert.equal(rl.blocked("ip"), true);
});

test("windowMs가 지나면 풀린다", () => {
  let t = 0;
  const rl = createRateLimiter({ max: 2, windowMs: 1000, now: () => t });
  rl.recordFailure("ip");
  rl.recordFailure("ip");
  assert.equal(rl.blocked("ip"), true);
  t = 1001;
  assert.equal(rl.blocked("ip"), false);
});

test("clear 후 풀리고 키가 다르면 서로 영향 없음", () => {
  const rl = createRateLimiter({ max: 1, windowMs: 1000, now: () => 0 });
  rl.recordFailure("a");
  assert.equal(rl.blocked("a"), true);
  assert.equal(rl.blocked("b"), false);
  rl.clear("a");
  assert.equal(rl.blocked("a"), false);
});

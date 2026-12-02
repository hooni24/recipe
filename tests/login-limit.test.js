// 최종 리뷰에서 나온 로그인 제한 문제 재현: 동시 요청, 헤더 위조, null 본문.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { startTestServer, PASSWORD } from "./_helpers.js";

let s;
before(async () => { s = await startTestServer(); });
after(() => s.close());

// 헤더를 먼저 보내고 본문은 delayMs 뒤에 보내는 원시 로그인 요청. 상태 코드를 돌려준다.
function slowLogin(ip, password, delayMs) {
  const port = Number(new URL(s.url).port);
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, "127.0.0.1");
    const body = JSON.stringify({ password });
    sock.write(
      `POST /api/login HTTP/1.1\r\nHost: x\r\ncf-connecting-ip: ${ip}\r\nContent-Type: application/json\r\n` +
        `Content-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n`,
    );
    setTimeout(() => sock.write(body), delayMs);
    let data = "";
    sock.on("data", (c) => (data += c));
    sock.on("error", reject);
    sock.on("close", () => resolve(Number(data.match(/^HTTP\/1\.1 (\d+)/)[1])));
  });
}

test("본문이 늦게 도착하는 동시 요청 10개도 같은 IP에서는 5번까지만 비밀번호를 시험할 수 있다", async () => {
  const results = await Promise.all(Array.from({ length: 10 }, () => slowLogin("55.55.55.55", "wrong", 300)));
  assert.equal(results.filter((c) => c === 401).length, 5, JSON.stringify(results));
  assert.equal(results.filter((c) => c === 429).length, 5, JSON.stringify(results));
});

test("헤더를 바꿔 가며 틀려도 전체 실패가 30번을 넘으면 맞는 비밀번호도 429", async () => {
  const t = await startTestServer(); // 전체 한도는 서버 단위라 다른 테스트의 실패가 섞이지 않게 새 서버를 쓴다
  try {
    for (let i = 0; i < 30; i++) {
      const r = await t.req("/api/login", { method: "POST", body: { password: "wrong" }, headers: { "cf-connecting-ip": `66.66.0.${i}` } });
      assert.equal(r.status, 401, `i=${i}`);
    }
    const r = await t.req("/api/login", { method: "POST", body: { password: PASSWORD }, headers: { "cf-connecting-ip": "66.66.1.1" } });
    assert.equal(r.status, 429);
    assert.equal(r.headers.get("set-cookie"), null);
  } finally {
    await t.close();
  }
});

test("로그인 본문이 null·배열·문자열이어도 500이 아니라 401", async () => {
  // 위 테스트로 전체 한도가 찼을 수 있으므로 새 서버에서 시험한다.
  const t = await startTestServer();
  try {
    for (const body of ["null", "[]", '"pw"', "123"]) {
      const r = await t.req("/api/login", { method: "POST", body, headers: { "content-type": "application/json", "cf-connecting-ip": "77.77.77.77" } });
      assert.equal(r.status, 401, body);
    }
  } finally {
    await t.close();
  }
});

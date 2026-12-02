// 세션 토큰 서명·검증과 로그인 시도 제한.
import { createHmac, timingSafeEqual } from "node:crypto";

const YEAR_MS = 365 * 24 * 3600 * 1000;

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  if (x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}

const mac = (secret, text) => createHmac("sha256", secret).update(text).digest("hex");

// 토큰 형식: <만료 시각 ms>.<hmac-sha256 hex>
export function signSession(secret, nowMs, ttlMs = YEAR_MS) {
  const exp = String(nowMs + ttlMs);
  return `${exp}.${mac(secret, exp)}`;
}

export function verifySession(secret, token, nowMs) {
  if (typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [exp, sig] = parts;
  if (!/^\d{1,16}$/.test(exp) || sig === "") return false;
  if (!safeEqual(sig, mac(secret, exp))) return false;
  return nowMs <= Number(exp);
}

export function createRateLimiter({ max = 5, windowMs = 600000, now = Date.now } = {}) {
  const failures = new Map(); // key → 실패 시각 목록
  const recent = (key) => {
    const list = (failures.get(key) ?? []).filter((t) => now() - t < windowMs);
    if (list.length) failures.set(key, list);
    else failures.delete(key);
    return list;
  };
  return {
    blocked: (key) => recent(key).length >= max,
    recordFailure(key) {
      const list = recent(key);
      list.push(now());
      failures.set(key, list);
    },
    clear: (key) => void failures.delete(key),
  };
}

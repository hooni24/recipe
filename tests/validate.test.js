import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecipe } from "../src/validate.js";

test("제목이 없으면 오류", () => {
  const r = validateRecipe({});
  assert.equal(r.ok, false);
  assert.match(r.error, /제목/);
});

test("오류 메시지의 조사가 받침에 맞는다", () => {
  assert.equal(validateRecipe({}).error, "제목을 입력해 주세요.");
  assert.equal(validateRecipe({ title: "a", description: "가".repeat(201) }).error, "설명은 200자까지 쓸 수 있어요.");
  assert.equal(validateRecipe({ title: "a", servings: "가".repeat(21) }).error, "분량은 20자까지 쓸 수 있어요.");
  assert.equal(validateRecipe({ title: "a", time: "가".repeat(21) }).error, "조리 시간은 20자까지 쓸 수 있어요.");
  assert.equal(validateRecipe({ title: "a", tags: Array(11).fill("t") }).error, "태그는 10개까지 쓸 수 있어요.");
});

test("제목 81자는 오류, 80자는 통과", () => {
  assert.equal(validateRecipe({ title: "가".repeat(81) }).ok, false);
  assert.equal(validateRecipe({ title: "가".repeat(80) }).ok, true);
});

test("최소 입력은 기본값을 채운다", () => {
  const r = validateRecipe({ title: " 김치찜 " });
  assert.equal(r.ok, true);
  assert.equal(r.value.title, "김치찜");
  assert.equal(r.value.emoji, "🍽️");
  assert.deepEqual(r.value.tags, []);
  assert.deepEqual(r.value.ingredients, []);
  assert.deepEqual(r.value.steps, []);
  assert.equal(r.value.sourceUrl, "");
});

test("재료의 빈 줄은 버리고 ## 줄은 유지", () => {
  const r = validateRecipe({ title: "a", ingredients: ["## 양념", "", "고춧가루 | 1큰술"] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value.ingredients, ["## 양념", "고춧가루 | 1큰술"]);
});

test("출처 URL은 http(s)만", () => {
  assert.equal(validateRecipe({ title: "a", sourceUrl: "javascript:alert(1)" }).ok, false);
  assert.equal(validateRecipe({ title: "a", sourceUrl: "https://a.com/x" }).ok, true);
});

test("태그 11개는 오류", () => {
  const tags = Array.from({ length: 11 }, (_, i) => "t" + i);
  assert.equal(validateRecipe({ title: "a", tags }).ok, false);
});

test("순서 51단계는 오류", () => {
  const steps = Array.from({ length: 51 }, (_, i) => "s" + i);
  assert.equal(validateRecipe({ title: "a", steps }).ok, false);
});

test("객체가 아닌 입력은 오류", () => {
  assert.equal(validateRecipe(null).ok, false);
  assert.equal(validateRecipe("김치찜").ok, false);
  assert.equal(validateRecipe([]).ok, false);
});

test("HTML 특수문자 제목은 그대로 통과한다", () => {
  const r = validateRecipe({ title: "<script>alert(1)</script>" });
  assert.equal(r.ok, true);
  assert.equal(r.value.title, "<script>alert(1)</script>");
});

test("문자열이어야 할 곳에 숫자가 오면 오류", () => {
  assert.equal(validateRecipe({ title: 123 }).ok, false);
  assert.equal(validateRecipe({ title: "a", tags: "고기" }).ok, false);
});

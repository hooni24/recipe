import { test } from "node:test";
import assert from "node:assert/strict";
import {
  escapeHtml, parseIngredientLine, filterRecipes, collectTags, linesToArray, arrayToLines,
} from "../public/js/lib.js";

const R = [
  { id: 1, title: "묵은지 김치찜", tags: ["고기", "찌개·찜"], ingredients: ["## 본재료", "묵은지 | 1/2포기", "돼지 앞다리살 | 600g"] },
  { id: 2, title: "계란말이", tags: ["반찬", "빠른요리"], ingredients: ["계란 | 5개", "쪽파 | 2줄기"] },
  { id: 3, title: "된장찌개", tags: ["찌개·찜", "빠른요리"], ingredients: ["된장 | 2큰술", "두부 | 1/2모"] },
];

test("escapeHtml은 & < > \" ' 를 바꾼다", () => {
  assert.equal(escapeHtml(`<script>"&'`), "&lt;script&gt;&quot;&amp;&#39;");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(12), "12");
});

test("parseIngredientLine", () => {
  assert.deepEqual(parseIngredientLine("## 양념"), { group: "양념" });
  assert.deepEqual(parseIngredientLine("묵은지 | 1/2포기"), { name: "묵은지", amount: "1/2포기" });
  assert.deepEqual(parseIngredientLine("소금"), { name: "소금", amount: "" });
  assert.deepEqual(parseIngredientLine("a | b | c"), { name: "a", amount: "b | c" });
});

test("filterRecipes: 태그만", () => {
  assert.deepEqual(filterRecipes(R, "찌개·찜", "").map((r) => r.id), [1, 3]);
  assert.deepEqual(filterRecipes(R, "전체", "").map((r) => r.id), [1, 2, 3]);
});

test("filterRecipes: 쿼리만(재료 이름으로 김치찜 찾기, 양은 검색하지 않음)", () => {
  assert.deepEqual(filterRecipes(R, "전체", "묵은지").map((r) => r.id), [1]);
  assert.deepEqual(filterRecipes(R, "전체", "두부").map((r) => r.id), [3]);
  assert.deepEqual(filterRecipes(R, "전체", "600g").map((r) => r.id), []);
  assert.deepEqual(filterRecipes(R, "전체", "빠른").map((r) => r.id), [2, 3]);
});

test("filterRecipes: 태그와 쿼리를 함께, 공백 쿼리는 무시, 결과 없음", () => {
  assert.deepEqual(filterRecipes(R, "빠른요리", "된장").map((r) => r.id), [3]);
  assert.deepEqual(filterRecipes(R, "전체", "   ").map((r) => r.id), [1, 2, 3]);
  assert.deepEqual(filterRecipes(R, "전체", "없는재료"), []);
});

test("collectTags는 중복 없이 등장 순", () => {
  assert.deepEqual(collectTags(R), ["고기", "찌개·찜", "반찬", "빠른요리"]);
});

test("linesToArray와 arrayToLines", () => {
  assert.deepEqual(linesToArray("a\n\n b \n"), ["a", "b"]);
  assert.deepEqual(linesToArray("a\r\nb"), ["a", "b"]);
  assert.equal(arrayToLines(["a", "b"]), "a\nb");
  assert.equal(arrayToLines([]), "");
});

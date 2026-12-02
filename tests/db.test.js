import { test } from "node:test";
import assert from "node:assert/strict";
import {
  openDb, listRecipes, getRecipe, createRecipe, updateRecipe, deleteRecipe,
  addPhoto, countPhotos, removePhoto,
} from "../src/db.js";

const sample = (over = {}) => ({
  title: "묵은지 김치찜", description: "푹 익힌 찜", servings: "3~4인분", time: "60분",
  emoji: "🍲", tags: ["고기", "찌개·찜"], ingredients: ["## 본재료", "묵은지 | 1/2포기"],
  steps: ["핏물을 뺀다.", "끓인다."], sourceUrl: "https://a.com/x", note: "메모", ...over,
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("만들고 다시 읽으면 같다", () => {
  const db = openDb(":memory:");
  const made = createRecipe(db, sample());
  assert.equal(typeof made.id, "number");
  const got = getRecipe(db, made.id);
  for (const k of Object.keys(sample())) assert.deepEqual(got[k], sample()[k], k);
  assert.deepEqual(got.photos, []);
});

test("수정하면 updatedAt이 바뀌고 createdAt은 그대로", async () => {
  const db = openDb(":memory:");
  const made = createRecipe(db, sample());
  await sleep(5);
  const upd = updateRecipe(db, made.id, sample({ title: "새 제목" }));
  assert.equal(upd.title, "새 제목");
  assert.equal(upd.createdAt, made.createdAt);
  assert.notEqual(upd.updatedAt, made.updatedAt);
});

test("없는 id는 getRecipe/updateRecipe/deleteRecipe가 null", () => {
  const db = openDb(":memory:");
  assert.equal(getRecipe(db, 999), null);
  assert.equal(updateRecipe(db, 999, sample()), null);
  assert.equal(deleteRecipe(db, 999), null);
});

test("삭제하면 사진 행도 지워지고 파일명 목록을 돌려준다", () => {
  const db = openDb(":memory:");
  const r = createRecipe(db, sample());
  addPhoto(db, r.id, "a.jpg");
  addPhoto(db, r.id, "b.jpg");
  assert.deepEqual(deleteRecipe(db, r.id), ["a.jpg", "b.jpg"]);
  assert.equal(getRecipe(db, r.id), null);
  assert.equal(db.prepare("select count(*) c from photos").get().c, 0);
});

test("사진은 올린 순서대로 나오고 removePhoto가 파일명을 돌려준다", () => {
  const db = openDb(":memory:");
  const r = createRecipe(db, sample());
  const p1 = addPhoto(db, r.id, "a.jpg");
  const p2 = addPhoto(db, r.id, "b.jpg");
  assert.equal(p1.url, "/uploads/a.jpg");
  assert.deepEqual(getRecipe(db, r.id).photos.map((p) => p.url), ["/uploads/a.jpg", "/uploads/b.jpg"]);
  assert.equal(countPhotos(db, r.id), 2);
  assert.equal(removePhoto(db, r.id, p1.id), "a.jpg");
  assert.deepEqual(getRecipe(db, r.id).photos.map((p) => p.id), [p2.id]);
});

test("다른 레시피의 photoId는 지우지 못한다", () => {
  const db = openDb(":memory:");
  const a = createRecipe(db, sample());
  const b = createRecipe(db, sample({ title: "b" }));
  const p = addPhoto(db, a.id, "a.jpg");
  assert.equal(removePhoto(db, b.id, p.id), null);
  assert.equal(countPhotos(db, a.id), 1);
});

test("없는 레시피에 사진을 붙이면 null", () => {
  const db = openDb(":memory:");
  assert.equal(addPhoto(db, 999, "a.jpg"), null);
});

test("사진이 없는 레시피도 listRecipes에서 photos가 빈 배열, 최근 수정 순", async () => {
  const db = openDb(":memory:");
  const a = createRecipe(db, sample({ title: "a" }));
  await sleep(5);
  createRecipe(db, sample({ title: "b" }));
  await sleep(5);
  updateRecipe(db, a.id, sample({ title: "a2" }));
  const list = listRecipes(db);
  assert.deepEqual(list.map((r) => r.title), ["a2", "b"]);
  assert.deepEqual(list[0].photos, []);
});

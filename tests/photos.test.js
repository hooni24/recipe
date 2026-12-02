import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isJpeg, savePhoto, deletePhotoFiles, MAX_PHOTO_BYTES, MAX_PHOTOS_PER_RECIPE } from "../src/photos.js";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test("상수", () => {
  assert.equal(MAX_PHOTO_BYTES, 5 * 1024 * 1024);
  assert.equal(MAX_PHOTOS_PER_RECIPE, 10);
});

test("isJpeg: JPEG는 true, PNG·빈 버퍼·짧은 버퍼는 false", () => {
  assert.equal(isJpeg(jpeg), true);
  assert.equal(isJpeg(png), false);
  assert.equal(isJpeg(Buffer.alloc(0)), false);
  assert.equal(isJpeg(Buffer.from([0xff, 0xd8])), false);
});

test("savePhoto는 .jpg 무작위 파일명을 돌려주고 내용이 같다, 두 번 저장하면 다른 이름", async () => {
  const dir = join(await mkdtemp(join(tmpdir(), "photos-")), "uploads"); // 아직 없는 폴더
  const a = await savePhoto(dir, jpeg);
  const b = await savePhoto(dir, jpeg);
  assert.match(a, /^[0-9a-f-]{36}\.jpg$/);
  assert.notEqual(a, b);
  assert.deepEqual(await readFile(join(dir, a)), jpeg);
});

test("deletePhotoFiles는 파일을 지우고 없는 파일이 섞여도 예외 없음", async () => {
  const dir = await mkdtemp(join(tmpdir(), "photos-"));
  await writeFile(join(dir, "x.jpg"), jpeg);
  await deletePhotoFiles(dir, ["x.jpg", "missing.jpg"]);
  assert.deepEqual(await readdir(dir), []);
});

test("deletePhotoFiles는 폴더 밖 경로를 지우지 않는다", async () => {
  const root = await mkdtemp(join(tmpdir(), "photos-"));
  const dir = join(root, "uploads");
  await savePhoto(dir, jpeg);
  await writeFile(join(root, "keep.txt"), "x");
  await deletePhotoFiles(dir, ["../keep.txt"]);
  assert.deepEqual(await readFile(join(root, "keep.txt"), "utf8"), "x");
});

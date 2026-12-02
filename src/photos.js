// 사진 파일 검사와 저장·삭제. 파일명에는 외부 입력을 쓰지 않는다.
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTOS_PER_RECIPE = 10;

export function isJpeg(buf) {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

export async function savePhoto(uploadDir, buf) {
  await mkdir(uploadDir, { recursive: true });
  const filename = `${randomUUID()}.jpg`;
  await writeFile(join(uploadDir, filename), buf);
  return filename;
}

export async function deletePhotoFiles(uploadDir, filenames) {
  for (const name of filenames) {
    // 경로 구분자가 섞인 이름은 폴더 밖을 건드리지 못하게 마지막 조각만 쓴다.
    if (basename(name) !== name) continue;
    try {
      await unlink(join(uploadDir, name));
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
  }
}

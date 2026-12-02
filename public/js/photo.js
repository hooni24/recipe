// 올리기 전에 사진을 줄인다: 긴 변 maxSide 이하, JPEG로 다시 인코딩(작은 사진은 키우지 않는다).

export async function resizeToJpeg(file, maxSide = 1600, quality = 0.82) {
  let bitmap;
  try {
    // 폰 사진의 회전 정보(EXIF)를 반영해 바로 세워서 그린다.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("사진으로 읽을 수 없는 파일이에요.");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff"; // 투명 PNG가 검게 나오지 않게 흰 바탕을 깐다.
  g.fillRect(0, 0, width, height);
  g.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("사진을 변환하지 못했어요."))), "image/jpeg", quality);
  });
}

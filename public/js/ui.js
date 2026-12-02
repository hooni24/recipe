// 화면 공용 조각: 아이콘, 사진 없는 레시피의 이모지 타일, 토스트.
import { escapeHtml } from "./lib.js";

const svg = (path, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

export const icons = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', 20),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>', 19),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 28),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18),
};

const PASTELS = ["#FFE0D6", "#FFF0B8", "#E6EBD2", "#FFD9D9", "#D8EEF0", "#F3E5CF"];

// 대표 사진이 있으면 사진, 없으면 이모지를 올린 파스텔 타일.
export function tile(recipe, className = "") {
  const photo = recipe.photos[0];
  if (photo) return `<div class="tile ${className}"><img src="${escapeHtml(photo.url)}" alt="" loading="lazy"></div>`;
  return `<div class="tile ${className}" style="background:${PASTELS[recipe.id % PASTELS.length]}">${escapeHtml(recipe.emoji)}</div>`;
}

export const pastel = (recipe) => PASTELS[recipe.id % PASTELS.length];

export function toast(message) {
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 2200);
}

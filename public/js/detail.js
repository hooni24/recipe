// 상세 화면: 사진, 시간·분량, 재료/순서 탭, 메모, 요리 시작.
import { escapeHtml, parseIngredientLine } from "./lib.js";
import { icons, pastel } from "./ui.js";

let tab = "ing";
let shownId = null;

function heroHtml(r, loggedIn) {
  if (r.photos.length) {
    return `<div class="hero photos">${r.photos.map((p) => `<img src="${escapeHtml(p.url)}" alt="${escapeHtml(r.title)}">`).join("")}</div>`;
  }
  return `<div class="tile hero" style="background:${pastel(r)}">${escapeHtml(r.emoji)}${loggedIn ? "<small>사진을 올리면 이 자리에 나와요</small>" : ""}</div>`;
}

function bodyHtml(r) {
  if (tab === "ing") {
    return `<ul class="il">${r.ingredients
      .map(parseIngredientLine)
      .map((i) => (i.group !== undefined ? `<li class="g">${escapeHtml(i.group)}</li>` : `<li><span>${escapeHtml(i.name)}</span><b>${escapeHtml(i.amount)}</b></li>`))
      .join("")}</ul>`;
  }
  const memo = r.note ? `<div class="memo"><b>메모</b>${escapeHtml(r.note)}</div>` : "";
  return `<ol class="sl">${r.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>${memo}`;
}

export function show(root, ctx, { id }) {
  const r = ctx.recipes.find((x) => x.id === id);
  if (shownId !== id) tab = "ing";
  shownId = id;
  const count = r.ingredients.filter((l) => parseIngredientLine(l).group === undefined).length;
  const link = /^https?:\/\//i.test(r.sourceUrl)
    ? `<a class="source" href="${escapeHtml(r.sourceUrl)}" target="_blank" rel="noopener noreferrer">출처 보기</a>`
    : "";

  root.innerHTML = `
    <div class="bar"><button class="cbtn" id="back" aria-label="목록으로">${icons.back}</button>
      ${ctx.loggedIn ? `<button class="cbtn" id="edit">수정</button>` : ""}</div>
    ${heroHtml(r, ctx.loggedIn)}
    <div class="sheet">
      <h1>${escapeHtml(r.title)}</h1>
      ${r.description ? `<p class="desc">${escapeHtml(r.description)}</p>` : ""}
      <div class="stats">
        ${r.time ? `<div class="stat"><b>시간</b><span>${escapeHtml(r.time)}</span></div>` : ""}
        ${r.servings ? `<div class="stat"><b>분량</b><span>${escapeHtml(r.servings)}</span></div>` : ""}
      </div>
      <div class="seg" role="tablist">
        <button role="tab" data-tab="ing" class="${tab === "ing" ? "on" : ""}">재료 ${count}</button>
        <button role="tab" data-tab="st" class="${tab === "st" ? "on" : ""}">순서 ${r.steps.length}</button>
      </div>
      <div id="body">${bodyHtml(r)}</div>
      ${link}
    </div>
    <div class="cta"><button id="go">요리 시작</button></div>`;

  root.querySelector("#back").onclick = () => ctx.go("#/");
  root.querySelector("#go").onclick = () => ctx.go(`#/cook/${id}`);
  root.querySelector("#edit")?.addEventListener("click", () => ctx.go(`#/edit/${id}`));
  root.querySelector(".seg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    tab = b.dataset.tab; // 탭만 바꾸므로 스크롤 위치는 그대로 유지된다.
    root.querySelectorAll(".seg button").forEach((x) => x.classList.toggle("on", x === b));
    root.querySelector("#body").innerHTML = bodyHtml(r);
  });
}

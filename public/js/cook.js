// 요리 화면: 큰 글씨, 재료·순서 체크, 진행 막대, 화면 꺼짐 방지.
import { escapeHtml, parseIngredientLine } from "./lib.js";
import { icons } from "./ui.js";

// 레시피별 체크 상태. 나갔다 돌아와도 남고, 새로고침하면 초기화된다.
const checked = new Map();

let lock = null;
let onVisible = null;
let pillEl = null;

const paintPill = () => pillEl && (pillEl.hidden = !lock);

async function requestLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    lock = await navigator.wakeLock.request("screen");
    lock.addEventListener("release", () => {
      lock = null;
      paintPill();
    });
  } catch {
    lock = null; // 거부되면 표시를 숨기고 그냥 진행한다.
  }
  paintPill();
}

export function hide() {
  if (onVisible) document.removeEventListener("visibilitychange", onVisible);
  onVisible = null;
  lock?.release().catch(() => {});
  lock = null;
  pillEl = null;
}

export function show(root, ctx, { id }) {
  hide();
  const r = ctx.recipes.find((x) => x.id === id);
  if (!checked.has(id)) checked.set(id, new Set());
  const done = checked.get(id);

  let n = 0;
  const ingHtml = r.ingredients
    .map(parseIngredientLine)
    .map((i) =>
      i.group !== undefined
        ? `<div class="cg">${escapeHtml(i.group)}</div>`
        : `<button class="ci" data-k="i${n++}"><span class="dot"></span><span class="t">${escapeHtml(i.name)}</span><span class="am">${escapeHtml(i.amount)}</span></button>`,
    )
    .join("");
  const stepHtml = r.steps
    .map((s, i) => `<button class="cs" data-k="s${i}"><div class="h"><span>${i + 1}단계</span><span class="dot"></span></div><p>${escapeHtml(s)}</p></button>`)
    .join("");

  root.innerHTML = `<div class="cook">
    <div class="ctop"><div class="crow">
      <button class="xbtn" id="exit" aria-label="나가기">${icons.x}</button>
      <span class="ttl">${escapeHtml(r.title)}</span>
      <span class="pill" id="pill" hidden><i></i>화면 켜짐</span></div>
      <div class="prog"><div id="bar"></div></div></div>
    <h2>재료</h2>${ingHtml}
    <h2>순서</h2>${stepHtml}</div>`;

  const paint = () => {
    root.querySelectorAll("[data-k]").forEach((b) => {
      const on = done.has(b.dataset.k);
      b.classList.toggle("done", on);
      b.querySelector(".dot").innerHTML = on ? icons.check : "";
    });
    const finished = r.steps.filter((_, i) => done.has(`s${i}`)).length;
    root.querySelector("#bar").style.width = `${r.steps.length ? (finished / r.steps.length) * 100 : 0}%`;
  };
  root.querySelector(".cook").addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]");
    if (!b) return;
    const k = b.dataset.k;
    if (done.has(k)) done.delete(k);
    else done.add(k);
    paint();
  });
  root.querySelector("#exit").onclick = () => ctx.go(`#/r/${id}`);
  paint();

  pillEl = root.querySelector("#pill");
  onVisible = () => {
    if (document.visibilityState === "visible" && !lock) requestLock();
  };
  document.addEventListener("visibilitychange", onVisible);
  requestLock();
}

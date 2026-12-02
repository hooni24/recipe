// 목록 화면: 검색, 태그 칩, 한 줄 목록.
import { collectTags, escapeHtml, filterRecipes } from "./lib.js";
import { icons, tile } from "./ui.js";

// 상세에 갔다 돌아와도 검색 상태가 남도록 모듈에 둔다.
const filter = { tag: "전체", q: "" };

export function show(root, ctx) {
  const tags = ["전체", ...collectTags(ctx.recipes)];
  if (!tags.includes(filter.tag)) filter.tag = "전체";

  root.innerHTML = `<div class="pad">
    <div class="top"><h1>레시피</h1>
      <button class="me ${ctx.loggedIn ? "on" : ""}" id="me" aria-label="${ctx.loggedIn ? "로그아웃" : "가족 로그인"}">${icons.user}</button></div>
    <label class="search">${icons.search}<input id="q" type="search" placeholder="이름이나 재료로 찾기" value="${escapeHtml(filter.q)}"></label>
    <div class="chips" id="chips"></div>
    <p class="cnt" id="cnt"></p>
    <div class="rows" id="rows"></div>
  </div>
  ${ctx.loggedIn ? `<button class="fab" id="add" aria-label="레시피 올리기">${icons.plus}</button>` : ""}`;

  const paintChips = () => {
    root.querySelector("#chips").innerHTML = tags
      .map((t) => `<button class="chip ${t === filter.tag ? "on" : ""}" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`)
      .join("");
  };
  const paintRows = () => {
    const items = filterRecipes(ctx.recipes, filter.tag, filter.q);
    root.querySelector("#cnt").textContent = ctx.recipes.length ? `전체 ${items.length}개` : "";
    root.querySelector("#rows").innerHTML = items.length
      ? items
          .map(
            (r) => `<button class="rc" data-id="${r.id}">${tile(r)}<div><h3>${escapeHtml(r.title)}</h3>
              <p>${escapeHtml([r.time, r.servings].filter(Boolean).join(" · "))}</p></div></button>`,
          )
          .join("")
      : `<p class="empty">${ctx.recipes.length ? "찾는 레시피가 없어요.<br>다른 재료로 찾아 보세요." : "아직 레시피가 없어요.<br>가족 로그인 후 첫 레시피를 올려 보세요."}</p>`;
  };
  paintChips();
  paintRows();

  root.querySelector("#q").addEventListener("input", (e) => {
    filter.q = e.target.value;
    paintRows();
  });
  root.querySelector("#chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tag]");
    if (!b) return;
    filter.tag = b.dataset.tag;
    paintChips();
    paintRows();
  });
  root.querySelector("#rows").addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]");
    if (b) ctx.go(`#/r/${b.dataset.id}`);
  });
  root.querySelector("#me").addEventListener("click", () => ctx.onMe?.());
  root.querySelector("#add")?.addEventListener("click", () => ctx.go("#/new"));
}

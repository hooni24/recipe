// 등록·수정 폼. 로그인한 가족만 들어올 수 있다.
import { api } from "./api.js";
import { arrayToLines, escapeHtml, linesToArray } from "./lib.js";
import { resizeToJpeg } from "./photo.js";
import { icons } from "./ui.js";

const MAX_PHOTOS = 10;
let notice = ""; // 저장은 됐지만 일부 사진이 실패했을 때 수정 화면에서 보여 줄 안내

const BLANK = { title: "", emoji: "", description: "", servings: "", time: "", tags: [], ingredients: [], steps: [], sourceUrl: "", note: "", photos: [] };

const input = (id, label, value, extra = "") =>
  `<label class="lbl" for="${id}">${label}</label><input class="field" id="${id}" value="${escapeHtml(value)}" ${extra}>`;
const area = (id, label, value, rows, placeholder = "") =>
  `<label class="lbl" for="${id}">${label}</label><textarea class="field" id="${id}" rows="${rows}" placeholder="${escapeHtml(placeholder)}">${escapeHtml(value)}</textarea>`;

export function show(root, ctx, { id } = {}) {
  if (!ctx.loggedIn) {
    ctx.toast("가족 로그인이 필요해요.");
    return ctx.go("#/");
  }
  const editing = id !== undefined;
  const r = editing ? ctx.recipes.find((x) => x.id === id) : BLANK;
  const removed = new Set(); // 지울 기존 사진 id
  const added = []; // 새로 올릴 File
  const previews = new Map(); // File → 미리보기 주소
  const back = editing ? `#/r/${id}` : "#/";

  root.innerHTML = `<form class="form" id="form" novalidate>
    <div class="ctop"><div class="crow">
      <button type="button" class="xbtn" id="cancel" aria-label="닫기">${icons.x}</button>
      <span class="ttl">${editing ? "레시피 고치기" : "새 레시피"}</span></div></div>
    <div class="formbody">
      ${notice ? `<p class="err" role="alert">${escapeHtml(notice)}</p>` : ""}
      ${input("f-title", "제목", r.title, 'maxlength="80" required')}
      <div class="two">
        <div>${input("f-emoji", "이모지", r.emoji, 'maxlength="8" placeholder="🍲"')}</div>
        <div>${input("f-time", "시간", r.time, 'maxlength="20" placeholder="30분"')}</div>
        <div>${input("f-serv", "분량", r.servings, 'maxlength="20" placeholder="2인분"')}</div>
      </div>
      ${input("f-desc", "한 줄 설명", r.description, 'maxlength="200"')}
      ${input("f-tags", "태그 (쉼표로 구분)", r.tags.join(", "), 'placeholder="반찬, 빠른요리"')}
      ${area("f-ing", "재료 (한 줄에 하나)", arrayToLines(r.ingredients), 7, "## 본재료\n묵은지 | 1/2포기\n돼지 앞다리살 | 600g")}
      <p class="hint">이름과 양은 | 로 나누고, ## 로 시작하는 줄은 소제목이 돼요.</p>
      ${area("f-steps", "순서 (한 줄에 한 단계)", arrayToLines(r.steps), 7, "돼지고기를 찬물에 담가 핏물을 뺀다.")}
      ${input("f-src", "출처 주소", r.sourceUrl, 'type="url" maxlength="300" placeholder="https://"')}
      ${area("f-note", "메모", r.note, 3)}
      <span class="lbl">사진</span>
      <div class="thumbs" id="thumbs"></div>
      <label class="btn ghost addphoto" for="f-files">사진 추가</label>
      <input id="f-files" type="file" accept="image/*" multiple hidden>
      <p class="err" id="err" role="alert"></p>
      <button class="btn big" id="save">저장</button>
      ${editing ? `<button type="button" class="btn danger" id="del">레시피 삭제</button>` : ""}
    </div></form>`;
  notice = "";

  const $ = (sel) => root.querySelector(sel);
  const err = $("#err");
  const keptPhotos = () => r.photos.filter((p) => !removed.has(p.id));

  function paintThumbs() {
    const parts = keptPhotos().map(
      (p) => `<div class="th"><img src="${escapeHtml(p.url)}" alt=""><button type="button" data-old="${p.id}" aria-label="사진 지우기">${icons.x}</button></div>`,
    );
    added.forEach((f, i) => {
      if (!previews.has(f)) previews.set(f, URL.createObjectURL(f));
      parts.push(`<div class="th"><img src="${previews.get(f)}" alt=""><button type="button" data-new="${i}" aria-label="사진 빼기">${icons.x}</button></div>`);
    });
    $("#thumbs").innerHTML = parts.join("");
  }
  paintThumbs();

  $("#thumbs").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.old) removed.add(Number(b.dataset.old));
    if (b.dataset.new) added.splice(Number(b.dataset.new), 1);
    paintThumbs();
  });
  $("#f-files").addEventListener("change", (e) => {
    for (const f of e.target.files) {
      if (keptPhotos().length + added.length >= MAX_PHOTOS) {
        ctx.toast(`사진은 레시피당 ${MAX_PHOTOS}장까지 올릴 수 있어요.`);
        break;
      }
      added.push(f);
    }
    e.target.value = "";
    paintThumbs();
  });
  $("#cancel").onclick = () => ctx.go(back);

  const collect = () => ({
    title: $("#f-title").value,
    emoji: $("#f-emoji").value,
    description: $("#f-desc").value,
    servings: $("#f-serv").value,
    time: $("#f-time").value,
    tags: $("#f-tags").value.split(",").map((t) => t.trim()).filter(Boolean),
    ingredients: linesToArray($("#f-ing").value),
    steps: linesToArray($("#f-steps").value),
    sourceUrl: $("#f-src").value,
    note: $("#f-note").value,
  });

  $("#form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const save = $("#save");
    save.disabled = true;
    save.textContent = "저장 중…";
    err.textContent = "";
    try {
      const saved = await api.saveRecipe(editing ? id : null, collect()); // 실패하면 아래로 가지 않고 폼 내용이 그대로 남는다.
      const failures = [];
      for (const pid of removed) {
        try {
          await api.deletePhoto(saved.id, pid);
        } catch (ex) {
          failures.push(`사진 지우기 실패 (${ex.message})`);
        }
      }
      for (const f of added) {
        try {
          await api.uploadPhoto(saved.id, await resizeToJpeg(f));
        } catch (ex) {
          failures.push(`${f.name}: ${ex.message}`);
        }
      }
      await ctx.reload();
      if (failures.length) {
        notice = `레시피는 저장됐지만 사진 ${failures.length}건이 안 됐어요. ${failures.join(" / ")}`;
        const target = `#/edit/${saved.id}`;
        // 이미 수정 화면이면 해시가 안 바뀌므로 직접 다시 그린다.
        if (location.hash === target) show(root, ctx, { id: saved.id });
        else ctx.go(target);
        return;
      }
      ctx.toast("저장했어요.");
      ctx.go(`#/r/${saved.id}`);
    } catch (ex) {
      err.textContent = ex.message;
      err.scrollIntoView({ block: "center" });
      if (ex.status === 401) {
        ctx.setLoggedIn(false);
        err.textContent = "로그인이 풀렸어요. 목록에서 다시 로그인해 주세요. (입력한 내용은 이 화면에 남아 있어요)";
      }
    } finally {
      save.disabled = false;
      save.textContent = "저장";
    }
  });

  $("#del")?.addEventListener("click", async () => {
    if (!confirm("이 레시피를 삭제할까요? 사진도 함께 지워지고 되돌릴 수 없어요.")) return;
    try {
      await api.deleteRecipe(id);
      await ctx.reload();
      ctx.toast("삭제했어요.");
      ctx.go("#/");
    } catch (ex) {
      err.textContent = ex.message;
    }
  });
}

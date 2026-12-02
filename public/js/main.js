// 라우터와 전역 상태. 해시 주소: #/  #/r/:id  #/cook/:id  #/new  #/edit/:id
import { api } from "./api.js";
import { toast } from "./ui.js";
import * as list from "./list.js";
import * as detail from "./detail.js";
import * as cook from "./cook.js";

const root = document.getElementById("app");

const ctx = {
  recipes: [],
  loggedIn: false,
  go: (hash) => {
    location.hash = hash;
  },
  toast,
  async reload() {
    ctx.recipes = await api.listRecipes();
  },
  setLoggedIn(v) {
    ctx.loggedIn = v;
  },
};

// [해시 패턴, 뷰 모듈, id가 필요한가]. 폼은 이후 태스크에서 추가된다.
const routes = [
  [/^(?:#\/?)?$/, list, false],
  [/^#\/r\/(\d+)$/, detail, true],
  [/^#\/cook\/(\d+)$/, cook, true],
];

let current = null;

function route() {
  for (const [pattern, view, needsId] of routes) {
    const m = location.hash.match(pattern);
    if (!m) continue;
    const id = m[1] ? Number(m[1]) : undefined;
    if (needsId && !ctx.recipes.some((r) => r.id === id)) return ctx.go("#/");
    current?.hide?.(); // 떠나는 화면이 잡고 있던 자원(화면 꺼짐 방지 등)을 놓는다.
    current = view;
    window.scrollTo(0, 0);
    return view.show(root, ctx, { id });
  }
  ctx.go("#/");
}

async function start() {
  try {
    const [me, recipes] = await Promise.all([api.me(), api.listRecipes()]);
    ctx.loggedIn = me.loggedIn;
    ctx.recipes = recipes;
  } catch (err) {
    root.innerHTML = `<p class="loading">${err.message}<br><br><button class="chip on" id="retry">다시 시도</button></p>`;
    document.getElementById("retry").onclick = start;
    return;
  }
  window.addEventListener("hashchange", route);
  route();
}

start();

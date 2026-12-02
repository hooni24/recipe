// 라우터와 전역 상태. 해시 주소: #/  #/r/:id  #/cook/:id  #/new  #/edit/:id
import { api } from "./api.js";
import { toast } from "./ui.js";
import * as list from "./list.js";
import * as detail from "./detail.js";
import * as cook from "./cook.js";
import * as form from "./form.js";
import { logout, openLogin } from "./login.js";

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
  refresh: () => route(), // 로그인 상태가 바뀐 뒤 지금 화면을 다시 그린다.
  onMe: () => (ctx.loggedIn ? logout(ctx) : openLogin(ctx)),
};

// [해시 패턴, 뷰 모듈, id가 필요한가]
const routes = [
  [/^(?:#\/?)?$/, list, false],
  [/^#\/r\/(\d+)$/, detail, true],
  [/^#\/cook\/(\d+)$/, cook, true],
  [/^#\/new$/, form, false],
  [/^#\/edit\/(\d+)$/, form, true],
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
    // 오프라인이면 로그인 확인은 건너뛰고 보기 전용으로 연다(레시피는 캐시에서 온다).
    const [me, recipes] = await Promise.all([api.me().catch(() => ({ loggedIn: false })), api.listRecipes()]);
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

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

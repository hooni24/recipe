// 로그인 시트(가족 공용 비밀번호)와 로그아웃.
import { api } from "./api.js";
import { escapeHtml } from "./lib.js";

export function openLogin(ctx) {
  const wrap = document.createElement("div");
  wrap.className = "overlay";
  wrap.innerHTML = `<form class="sheetform" id="loginForm">
    <h2>가족 로그인</h2>
    <p class="hint">레시피를 올리고 고칠 때 필요해요. 보기만 할 때는 로그인하지 않아도 돼요.</p>
    <input class="field" id="pw" type="password" autocomplete="current-password" placeholder="가족 공용 비밀번호" required>
    <p class="err" id="err" role="alert"></p>
    <div class="btnrow"><button type="button" class="btn ghost" id="cancel">닫기</button><button class="btn" id="submit">로그인</button></div>
  </form>`;
  document.body.append(wrap);
  const pw = wrap.querySelector("#pw");
  const err = wrap.querySelector("#err");
  const close = () => wrap.remove();
  pw.focus();
  wrap.querySelector("#cancel").onclick = close;
  wrap.addEventListener("click", (e) => e.target === wrap && close());
  wrap.querySelector("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const submit = wrap.querySelector("#submit");
    submit.disabled = true;
    err.textContent = "";
    try {
      await api.login(pw.value);
      ctx.setLoggedIn(true);
      close();
      ctx.toast("가족으로 로그인했어요.");
      ctx.refresh();
    } catch (ex) {
      err.innerHTML = escapeHtml(ex.message);
      pw.select();
      submit.disabled = false;
    }
  });
}

export async function logout(ctx) {
  try {
    await api.logout();
  } catch (ex) {
    ctx.toast(ex.message);
    return;
  }
  ctx.setLoggedIn(false);
  ctx.toast("로그아웃했어요.");
  if (/^#\/(new|edit)/.test(location.hash)) ctx.go("#/");
  else ctx.refresh();
}

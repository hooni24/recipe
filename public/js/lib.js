// 화면용 순수 함수. 브라우저와 Node 테스트에서 모두 쓴다.

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

// 재료 한 줄: "## 소제목" 또는 "이름 | 양" 또는 "이름"
export function parseIngredientLine(line) {
  const text = String(line).trim();
  if (text.startsWith("##")) return { group: text.replace(/^#+/, "").trim() };
  const i = text.indexOf("|");
  if (i === -1) return { name: text, amount: "" };
  return { name: text.slice(0, i).trim(), amount: text.slice(i + 1).trim() };
}

export function filterRecipes(recipes, tag, query) {
  const q = String(query ?? "").trim().toLowerCase();
  return recipes.filter((r) => {
    if (tag !== "전체" && !r.tags.includes(tag)) return false;
    if (!q) return true;
    const names = r.ingredients.map(parseIngredientLine).filter((i) => i.name !== undefined).map((i) => i.name);
    return [r.title, ...names, ...r.tags].some((s) => s.toLowerCase().includes(q));
  });
}

export function collectTags(recipes) {
  return [...new Set(recipes.flatMap((r) => r.tags))];
}

export const linesToArray = (text) =>
  String(text ?? "").split(/\r?\n/).map((s) => s.trim()).filter((s) => s !== "");

export const arrayToLines = (lines) => lines.join("\n");

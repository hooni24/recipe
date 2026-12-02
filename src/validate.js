// 레시피 입력 검증과 정규화. 저장은 원문 그대로 하고, HTML 이스케이프는 화면이 맡는다.

const LIMITS = {
  title: 80,
  description: 200,
  servings: 20,
  time: 20,
  emoji: 8,
  sourceUrl: 300,
  note: 500,
  tags: { count: 10, each: 20 },
  ingredients: { count: 100, each: 100 },
  steps: { count: 50, each: 500 },
};

const fail = (error) => ({ ok: false, error });

// 한글 낱말의 마지막 글자에 받침이 있는지에 따라 조사를 붙인다.
const hasBatchim = (word) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
};
const eulReul = (word) => word + (hasBatchim(word) ? "을" : "를");
const eunNeun = (word) => word + (hasBatchim(word) ? "은" : "는");

function readString(input, key, label, max, { required = false, fallback = "" } = {}) {
  const raw = input[key];
  if (raw === undefined || raw === null) {
    return required ? fail(`${eulReul(label)} 입력해 주세요.`) : { value: fallback };
  }
  if (typeof raw !== "string") return fail(`${eunNeun(label)} 글자로 입력해 주세요.`);
  const value = raw.trim();
  if (required && value === "") return fail(`${eulReul(label)} 입력해 주세요.`);
  if ([...value].length > max) return fail(`${eunNeun(label)} ${max}자까지 쓸 수 있어요.`);
  return { value };
}

function readLines(input, key, label, { count, each }) {
  const raw = input[key];
  if (raw === undefined || raw === null) return { value: [] };
  if (!Array.isArray(raw) || raw.some((x) => typeof x !== "string")) {
    return fail(`${eunNeun(label)} 글자 목록이어야 해요.`);
  }
  const value = raw.map((x) => x.trim()).filter((x) => x !== "");
  if (value.length > count) return fail(`${eunNeun(label)} ${count}개까지 쓸 수 있어요.`);
  if (value.some((x) => [...x].length > each)) {
    return fail(`${label}의 한 줄은 ${each}자까지 쓸 수 있어요.`);
  }
  return { value };
}

export function validateRecipe(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return fail("레시피 내용이 올바르지 않아요.");
  }
  const out = {};
  const strings = [
    ["title", "제목", LIMITS.title, { required: true }],
    ["description", "설명", LIMITS.description],
    ["servings", "분량", LIMITS.servings],
    ["time", "조리 시간", LIMITS.time],
    ["emoji", "이모지", LIMITS.emoji, { fallback: "🍽️" }],
    ["note", "메모", LIMITS.note],
  ];
  for (const [key, label, max, opts] of strings) {
    const r = readString(input, key, label, max, opts);
    if (r.ok === false) return r;
    out[key] = r.value;
  }
  if (out.emoji === "") out.emoji = "🍽️";

  const url = readString(input, "sourceUrl", "출처 주소", LIMITS.sourceUrl);
  if (url.ok === false) return url;
  if (url.value !== "" && !/^https?:\/\/\S+$/i.test(url.value)) {
    return fail("출처 주소는 http:// 또는 https://로 시작해야 해요.");
  }
  out.sourceUrl = url.value;

  for (const [key, label] of [["tags", "태그"], ["ingredients", "재료"], ["steps", "순서"]]) {
    const r = readLines(input, key, label, LIMITS[key]);
    if (r.ok === false) return r;
    out[key] = r.value;
  }
  return { ok: true, value: out };
}

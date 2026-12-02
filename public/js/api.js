// 서버 API 호출. 실패하면 서버가 준 한국어 메시지로 ApiError를 던진다.

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function call(path, { method = "GET", json, body, type } = {}) {
  const headers = {};
  let payload = body;
  if (json !== undefined) {
    payload = JSON.stringify(json);
    headers["Content-Type"] = "application/json";
  } else if (type) {
    headers["Content-Type"] = type;
  }
  let res;
  try {
    res = await fetch(path, { method, headers, body: payload, credentials: "same-origin" });
  } catch {
    throw new ApiError("연결을 확인해 주세요.", 0);
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? "요청에 실패했어요.", res.status);
  return data;
}

export const api = {
  me: () => call("/api/me"),
  login: (password) => call("/api/login", { method: "POST", json: { password } }),
  logout: () => call("/api/logout", { method: "POST" }),
  listRecipes: () => call("/api/recipes"),
  saveRecipe: (id, input) =>
    id == null
      ? call("/api/recipes", { method: "POST", json: input })
      : call(`/api/recipes/${id}`, { method: "PUT", json: input }),
  deleteRecipe: (id) => call(`/api/recipes/${id}`, { method: "DELETE" }),
  uploadPhoto: (id, blob) => call(`/api/recipes/${id}/photos`, { method: "POST", body: blob, type: "image/jpeg" }),
  deletePhoto: (id, photoId) => call(`/api/recipes/${id}/photos/${photoId}`, { method: "DELETE" }),
};

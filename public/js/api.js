const TOKEN_KEY = "hc_token";
const USER_KEY = "hc_user";

export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },
  get user() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY));
    } catch {
      return null;
    }
  },
  set(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = "GET", body } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (session.token) headers.Authorization = `Bearer ${session.token}`;

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, navigator.onLine ? "Serverga ulanib bo'lmadi. Qayta urinib ko'ring" : "Internet yo'q");
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // javob JSON emas
  }

  const isAuthForm = path === "/auth/login" || path === "/auth/register";
  if (response.status === 401 && !isAuthForm) {
    session.clear();
    window.dispatchEvent(new CustomEvent("session-expired", { detail: data?.message }));
  }
  if (!response.ok) throw new ApiError(response.status, data?.message || "Xatolik yuz berdi");
  return data;
}

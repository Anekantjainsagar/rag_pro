const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function request(path: string, options: RequestInit = {}) {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Request failed");
  }
  return res.json();
}

export const api = {
  register: (data: { email: string; password: string; name: string }) =>
    request("/auth/register", { method: "POST", body: JSON.stringify(data) }),

  login: (data: { email: string; password: string }) =>
    request("/auth/login", { method: "POST", body: JSON.stringify(data) }),

  me: () => request("/auth/me"),

  getUsers: () => request("/admin/users"),

  getStats: () => request("/admin/stats"),

  getLoginStats: () => request("/admin/login-stats"),

  getLoginAttempts: () => request("/admin/login-attempts"),

  getAdminSessions: () => request("/admin/sessions"),

  getAdminSessionMessages: (sessionId: string) => request(`/admin/sessions/${sessionId}/messages`),

  deleteMessage: (messageId: string) => request(`/admin/messages/${messageId}`, { method: "DELETE" }),

  getAdminDocuments: () => request("/admin/documents"),

  createSession: () => request("/chat/sessions", { method: "POST" }),

  listSessions: () => request("/chat/sessions"),

  deleteSession: (id: string) => request(`/chat/sessions/${id}`, { method: "DELETE" }),

  getMessages: (sessionId: string) => request(`/chat/sessions/${sessionId}/messages`),

  sendMessage: (sessionId: string, content: string) =>
    request(`/chat/sessions/${sessionId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),

  getDocumentCount: () => request("/documents/count"),

  getDocuments: (sessionId?: string) => {
    let path = "/documents";
    if (sessionId) path += `?session_id=${sessionId}`;
    return request(path);
  },

  getDocumentContent: (id: string) => request(`/documents/${id}/content`),

  getLangSmithStats: () => request("/admin/langsmith/stats"),

  getLangSmithRuns: () => request("/admin/langsmith/runs"),

  shareLangSmithRun: (runId: string) => request(`/admin/langsmith/share/${runId}`, { method: "POST" }),

  uploadDocument: (file: File, sessionId?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    if (sessionId) formData.append("session_id", sessionId);
    const token = getToken();
    return fetch(`${API_URL}/ingest`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    }).then(async (res) => {
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(err.detail || "Upload failed");
      }
      return res.json();
    });
  },
};

export function toUTCDate(iso: string): Date {
  const s = iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z";
  return new Date(s);
}

export function setToken(token: string) {
  localStorage.setItem("token", token);
}

export function clearToken() {
  localStorage.removeItem("token");
}

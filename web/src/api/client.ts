let csrfToken: string | null = null;
export const CSRF_HEADER_NAME = "x-csrf-token";

export async function refreshCsrfToken() {
  const r = await fetch("/api/csrf", { credentials: "include" });
  if (!r.ok) throw new Error("csrf_fetch_failed");
  const data = (await r.json()) as { csrfToken: string };
  csrfToken = data.csrfToken;
  return csrfToken;
}

export function getCsrfToken() {
  return csrfToken;
}

export async function apiFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers ?? {});
  headers.set("content-type", "application/json");

  const method = (init?.method ?? "GET").toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    if (!csrfToken) await refreshCsrfToken();
    headers.set("x-csrf-token", csrfToken!);
  }

  const r = await fetch(input, { ...init, headers, credentials: "include" });
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(body?.error ?? `http_${r.status}`);
  }
  return (await r.json()) as T;
}


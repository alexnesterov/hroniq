import type { Session } from "./types";

// Сессия и выход ходят через прокси gateway (/auth/*) обычным fetch, без @ory/client-fetch:
// этот модуль попадает в стартовый чанк, а ory SDK грузится только на страницах авторизации.

const AUTH_BASE = "/auth";

interface WhoamiResponse {
  active?: boolean;
  identity?: {
    id: string;
    traits?: { email?: string };
  };
}

export async function getSession(): Promise<Session | null> {
  const res = await fetch(`${AUTH_BASE}/sessions/whoami`, {
    headers: { Accept: "application/json" },
    credentials: "include",
  });
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new Error(`session check failed with status ${res.status}`);

  const session = (await res.json()) as WhoamiResponse;
  const identity = session.identity;
  if (!session.active || !identity) return null;
  return { identityId: identity.id, email: String(identity.traits?.email ?? "") };
}

interface LogoutFlow {
  logout_token: string;
}

export async function logout(): Promise<void> {
  const flowRes = await fetch(`${AUTH_BASE}/self-service/logout/browser`, {
    headers: { Accept: "application/json" },
    credentials: "include",
  });
  // Сессии уже нет — считаем, что вышли.
  if (flowRes.status === 401) return;
  if (!flowRes.ok) throw new Error(`logout flow failed with status ${flowRes.status}`);

  const { logout_token } = (await flowRes.json()) as LogoutFlow;
  const logoutRes = await fetch(`${AUTH_BASE}/self-service/logout?token=${encodeURIComponent(logout_token)}`, {
    headers: { Accept: "application/json" },
    credentials: "include",
  });
  if (logoutRes.status === 401) return;
  if (!logoutRes.ok) throw new Error(`logout failed with status ${logoutRes.status}`);
}

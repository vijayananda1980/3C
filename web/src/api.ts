// The 3C backend's REST API: signed-in calls carry the access token, and a 401 renews the session once with the refresh token.
import type { Session } from "./types";

const KEY = "3c.session";
let session: Session | null = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
})();
let refreshing: Promise<boolean> | null = null;
const listeners = new Set<(signedIn: boolean) => void>();

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function getSession() {
  return session;
}
export function setSession(next: Session | null) {
  session = next;
  if (next) localStorage.setItem(KEY, JSON.stringify(next));
  else localStorage.removeItem(KEY);
  listeners.forEach((f) => f(!!next));
}
export function onSessionChange(f: (signedIn: boolean) => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

async function refresh(): Promise<boolean> {
  if (!session) return false;
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${API_BASE}/v1/auth/refresh`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refreshToken: session!.refreshToken }),
      });
      if (!res.ok) {
        setSession(null);
        return false;
      }
      setSession(await res.json());
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const send = () =>
    fetch(`${API_BASE}/v1${path}`, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: {
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(init.auth !== false && session ? { authorization: `Bearer ${session.accessToken}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  let res: Response;
  try {
    res = await send();
  } catch {
    throw new ApiError(0, "offline", "Can't reach the server. Check your connection.");
  }
  if (res.status === 401 && init.auth !== false && session && (await refresh())) res = await send();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } }).error;
    throw new ApiError(res.status, err?.code ?? "error", err?.message ?? "That didn't go through. Try again.");
  }
  return data as T;
}

/** A fresh access token for the socket, renewing the session first if it's about to lapse. */
export async function socketToken() {
  if (!session) return "";
  try {
    const [, payload] = session.accessToken.split(".");
    const { exp } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (exp * 1000 - Date.now() < 30_000) await refresh();
  } catch {
    await refresh();
  }
  return session?.accessToken ?? "";
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : "That didn't go through. Try again.");

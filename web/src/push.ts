// Locked-phone alerts through Firebase Cloud Messaging: the browser gets a token and registers it with the backend.
import { api } from "./api";
import type { AppConfig } from "./types";

const TOKEN_KEY = "3c.pushToken";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";

export async function enablePush(config: AppConfig | null): Promise<"on" | "unavailable" | "denied"> {
  if (!config?.firebase || !pushSupported()) return "unavailable";
  if (Notification.permission !== "granted") return "denied";
  try {
    const { initializeApp, getApps } = await import("firebase/app");
    const { getMessaging, getToken } = await import("firebase/messaging");
    const app = getApps()[0] ?? initializeApp(config.firebase.config);
    const sw = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?config=${encodeURIComponent(JSON.stringify(config.firebase.config))}`);
    const token = await getToken(getMessaging(app), { vapidKey: config.firebase.vapidKey, serviceWorkerRegistration: sw });
    if (!token) return "unavailable";
    await api("/devices", { body: { token, platform: "web" } });
    localStorage.setItem(TOKEN_KEY, token);
    return "on";
  } catch {
    return "unavailable";
  }
}

/** Stops push to this browser, on sign-out. */
export async function disablePush() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  localStorage.removeItem(TOKEN_KEY);
  await api("/devices/remove", { body: { token } }).catch(() => {});
}

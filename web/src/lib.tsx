import { Coffee, Cigarette, MessagesSquare, type LucideIcon } from "lucide-react";
import type { Break, Kind, Person } from "./types";

export const KINDS: Record<Kind, { label: string; title: string; icon: LucideIcon; cls: string; line: string; art: string }> = {
  chai: { label: "Chai", title: "Chai break", icon: Coffee, cls: "k-chai", line: "Cutting chai, now", art: "/art/chai.webp" },
  sutta: { label: "Sutta", title: "Sutta break", icon: Cigarette, cls: "k-sutta", line: "Quick smoke", art: "/art/sutta.webp" },
  chitchat: { label: "Chit Chat", title: "Chit chat", icon: MessagesSquare, cls: "k-chitchat", line: "Casual catch up", art: "/art/chitchat.webp" },
};

const RUNS_MS = 20 * 60_000;
export type Phase = "waiting" | "on" | "now" | "done" | "off";

/** Worked out on the phone as time passes, the same way the server does. */
export function phaseOf(b: Pick<Break, "status" | "startAt" | "minPeople" | "going">, now: number): Phase {
  if (b.status === "cancelled") return "off";
  const start = Date.parse(b.startAt);
  if (now > start + RUNS_MS) return "done";
  if (b.going.length >= b.minPeople) return now >= start ? "now" : "on";
  return "waiting";
}
export const isLive = (p: Phase) => p !== "done" && p !== "off";

export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
export const dayTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function whenText(b: Pick<Break, "status" | "startAt" | "minPeople" | "going">, now: number) {
  const mins = Math.round((Date.parse(b.startAt) - now) / 60_000);
  if (mins > 0) return `${clock(b.startAt)}, in ${mins} min`;
  if (mins === 0) return `${clock(b.startAt)}, right now`;
  if (!isLive(phaseOf(b, now))) return clock(b.startAt);
  return `${clock(b.startAt)}, started ${-mins} min ago`;
}

export const names = (people: Person[], me: string) => {
  const list = people.map((p) => (p.id === me ? "You" : p.name));
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
};

export const metres = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
export const directions = (lat: number, lon: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
export const mapSearch = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
export const telLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
export const whatsappLink = (phone: string, text = "") => `https://wa.me/${phone.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
export const rupees = (n: number) => `\u20b9${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export const hue = (name: string) => {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** Phone and browser alerts while the app is open; locked phones get them by push. */
export const alertsOn = () => typeof Notification !== "undefined" && Notification.permission === "granted" && localStorage.getItem("alerts") !== "off";

export async function notify(title: string, body: string) {
  if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
  if (!alertsOn() || document.visibilityState === "visible") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return void (await reg.showNotification(title, { body, icon: "/icon-192.png", tag: title }));
  } catch {
    /* fall through */
  }
  try {
    new Notification(title, { body, icon: "/icon-192.png" });
  } catch {
    /* only from the installed app on some phones */
  }
}

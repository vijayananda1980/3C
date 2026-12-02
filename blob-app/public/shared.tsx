import { Coffee, Cigarette, MessagesSquare, type LucideIcon } from "lucide-react";
export type StatusTone = "success" | "warning" | "attention" | "danger" | "neutral";

export type Kind = "chai" | "chutta" | "chitchat";
export type Person = { user: string; name: string };
export type Break = {
  id: string;
  kind: Kind;
  startAt: string;
  place: string;
  note: string;
  minPeople: number;
  host: string;
  hostName: string;
  status: string;
  createdAt: string;
  ring: boolean;
  going: Person[];
  skipping: Person[];
  messages: { user: string; name: string; text: string; at: string }[];
};
export type Crew = {
  id: string;
  name: string;
  code: string;
  spot: string;
  lat: number | null;
  lon: number | null;
  area: string;
};
export type Member = { user: string; name: string; free: boolean; freeSince: string | null; phone: string };
export type Plan = {
  id: string;
  hubName: string;
  hubKind: string;
  hubAddress: string;
  hubLat: number | null;
  hubLon: number | null;
  hubWebsite: string;
  startAt: string;
  tickets: number;
  note: string;
  host: string;
  hostName: string;
  status: string;
  bookingRef: string;
  priceEach: number | null;
  bookedByName: string;
  going: Person[];
  skipping: Person[];
};
export type Place = {
  id: string;
  name: string;
  kind: string;
  detail: string;
  address: string;
  lat: number;
  lon: number;
  distance: number;
  phone: string;
  website: string;
  hours: string;
};
export type State = {
  me: { id: string; name: string };
  crews: Crew[];
  crew: string | null;
  members: Member[];
  breaks: Break[];
  plans: Plan[];
};

export const KINDS: Record<Kind, { label: string; title: string; icon: LucideIcon; cls: string; line: string; art: string }> = {
  chai: { label: "Chai", title: "Chai break", icon: Coffee, cls: "k-chai", line: "Cutting chai, now", art: "/art/chai.webp" },
  chutta: { label: "Sutta", title: "Sutta break", icon: Cigarette, cls: "k-chutta", line: "Quick smoke", art: "/art/chutta.webp" },
  chitchat: { label: "Chit Chat", title: "Chit chat", icon: MessagesSquare, cls: "k-chitchat", line: "Casual catch up", art: "/art/chitchat.webp" },
};

/** A steady colour for a person's avatar, from their name. */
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

/** How long a break counts as happening after it starts. */
const RUNS_MS = 20 * 60000;

export type Phase = "off" | "waiting" | "on" | "now" | "done";
export function phaseOf(b: Break, now: number): Phase {
  if (b.status === "cancelled") return "off";
  const start = Date.parse(b.startAt);
  if (now > start + RUNS_MS) return "done";
  if (b.going.length >= b.minPeople) return now >= start ? "now" : "on";
  return "waiting";
}

export function phaseLabel(b: Break, now: number): { text: string; tone: StatusTone; busy?: boolean } {
  const phase = phaseOf(b, now);
  const short = b.minPeople - b.going.length;
  if (phase === "off") return { text: "Called off", tone: "neutral" };
  if (phase === "done") return { text: "Done", tone: "neutral" };
  if (phase === "now") return { text: "Happening now", tone: "success", busy: true };
  if (phase === "on") return { text: "It's on", tone: "success" };
  return { text: `Needs ${short} more`, tone: "attention" };
}

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export function whenText(b: Break, now: number) {
  const start = Date.parse(b.startAt);
  const mins = Math.round((start - now) / 60000);
  if (mins > 0) return `${clock(b.startAt)}, in ${mins} min`;
  if (mins === 0) return `${clock(b.startAt)}, right now`;
  if (phaseOf(b, now) === "done" || phaseOf(b, now) === "off") return clock(b.startAt);
  return `${clock(b.startAt)}, started ${-mins} min ago`;
}

export const names = (people: Person[], me: string) => {
  const list = people.map((p) => (p.user === me ? "You" : p.name));
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
};

export const send = async (method: string, path: string, body?: unknown) => {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data: { id?: string; code?: string; name?: string; error?: string } = await response
    .json()
    .catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "That didn't go through. Try again.");
  return data;
};

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "That didn't go through. Try again.";

/** Phone and browser alerts, when the person turned them on. */
export const alertsOn = () =>
  typeof Notification !== "undefined" &&
  Notification.permission === "granted" &&
  localStorage.getItem("alerts") !== "off";

export async function notify(title: string, body: string) {
  if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
  if (!alertsOn()) return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, icon: "/icon-192.png", badge: "/icon-192.png", tag: title });
      return;
    }
  } catch {
    // fall through to a plain notification
  }
  try {
    new Notification(title, { body, icon: "/icon-192.png" });
  } catch {
    // some browsers allow alerts only from the installed app
  }
}

export const dayTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export const metres = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

export const directions = (lat: number, lon: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;

export const telLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
/** WhatsApp wants digits with the country code; a 10-digit Indian number gets +91. */
export const whatsappLink = (phone: string, text = "") => {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};

export const rupees = (n: number) =>
  `\u20b9${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

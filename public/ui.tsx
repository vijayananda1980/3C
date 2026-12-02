import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { hue, initials, type Person } from "./shared.tsx";

export function Avatar({ name, size = 28, className = "" }: { name: string; size?: number; className?: string }) {
  return (
    <span
      className={`cc-avatar ${className}`}
      title={name}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38), ["--h" as string]: hue(name) }}
    >
      {initials(name) || "?"}
    </span>
  );
}

export function AvatarStack({ people, max = 5, size = 28 }: { people: Person[]; max?: number; size?: number }) {
  const shown = people.slice(0, max);
  return (
    <span className="flex items-center">
      {shown.map((p, i) => (
        <Avatar key={p.user} name={p.name} size={size} className={i ? "-ml-2" : ""} />
      ))}
      {people.length > max && (
        <span
          className="cc-avatar -ml-2 bg-muted text-muted-foreground"
          style={{ width: size, height: size, fontSize: 11, background: "var(--muted)", color: "var(--muted-foreground)" }}
        >
          +{people.length - max}
        </span>
      )}
    </span>
  );
}

export type PillTone = "on" | "wait" | "off" | "booked";
export function Pill({ tone, live, children }: { tone: PillTone; live?: boolean; children: ReactNode }) {
  return (
    <span className={`cc-pill cc-pill-${tone}`}>
      {live && <span className="cc-live-dot" />}
      {children}
    </span>
  );
}

export function IconTile({ icon: Icon, cls, size = 44 }: { icon: LucideIcon; cls: string; size?: number }) {
  return (
    <span
      className={`${cls} cc-grad flex shrink-0 items-center justify-center rounded-2xl`}
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} />
    </span>
  );
}

/** A section heading with a coloured mark. */
export function SectionTitle({ cls, icon: Icon, title, action }: { cls: string; icon: LucideIcon; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`${cls} cc-tint flex size-7 items-center justify-center rounded-lg`}>
        <Icon className="size-4" />
      </span>
      <h2 className="cc-font-display text-lg font-bold leading-none">{title}</h2>
      {action && <span className="ml-auto">{action}</span>}
    </div>
  );
}

/** A ringtone from the Web Audio API: two short tones, repeated until stopped. */
export function startRingtone() {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  let stopped = false;
  const beep = (at: number, freq: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.25, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.4);
  };
  const cycle = () => {
    if (stopped) return;
    const t = ctx.currentTime + 0.05;
    beep(t, 880);
    beep(t + 0.45, 660);
    beep(t + 0.9, 880);
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
  };
  cycle();
  const timer = setInterval(cycle, 2200);
  return () => {
    stopped = true;
    clearInterval(timer);
    ctx.close().catch(() => {});
    if (navigator.vibrate) navigator.vibrate(0);
  };
}

/** A kind's picture on a soft tinted disc. */
export function ArtTile({ src, cls, size = 52 }: { src: string; cls: string; size?: number }) {
  return (
    <span className={`${cls} cc-tint flex shrink-0 items-center justify-center rounded-2xl`} style={{ width: size, height: size }}>
      <img src={src} alt="" style={{ width: size * 0.86, height: size * 0.86 }} className="object-contain drop-shadow-sm" />
    </span>
  );
}

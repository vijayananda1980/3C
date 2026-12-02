import { useEffect, type ReactNode, type ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { hue, initials } from "./lib";
import type { Person } from "./types";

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
        <Avatar key={p.id} name={p.name} size={size} className={i ? "-ml-2" : ""} />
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

export function Button({ variant = "secondary", pending, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "secondary" | "ghost" | "danger"; pending?: boolean }) {
  const v = variant === "ghost" ? "cc-btn cc-btn-ghost" : variant === "danger" ? "cc-btn cc-btn-danger" : "cc-btn";
  return (
    <button {...rest} disabled={rest.disabled || pending} className={`${v} ${className}`}>
      {pending ? <span className="cc-spinner !size-4 !border-2" /> : null}
      {children}
    </button>
  );
}

/** A brand-coloured main button. */
export function GradButton({ cls, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { cls: string }) {
  return (
    <button {...rest} className={`${cls} cc-grad cc-tile flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-bold ${className}`}>
      {children}
    </button>
  );
}

export function Sheet({ open, onClose, title, description, children }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="cc-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="cc-sheet flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-auto">
            <h2 className="cc-font-display text-2xl font-bold leading-tight">{title}</h2>
            {description && <p className="mt-1 text-ui-sm text-muted-foreground">{description}</p>}
          </div>
          <button aria-label="Close" onClick={onClose} className="cc-btn cc-btn-ghost !px-2">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="cc-seg">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="cc-switch" />;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-ui-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export const Spinner = ({ label }: { label: string }) => (
  <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-ui-sm text-muted-foreground" role="status">
    <span className="cc-spinner" />
    {label}
  </div>
);

export const ErrorText = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="text-ui-sm text-destructive">{children}</p> : null);

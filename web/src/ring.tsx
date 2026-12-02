import { useEffect, useState } from "react";
import { Phone, PhoneOff, MapPin } from "lucide-react";
import { api } from "./api";
import { KINDS, phaseOf, whenText } from "./lib";
import type { Break } from "./types";
import { Avatar, startRingtone } from "./ui";

const RINGS_MS = 75000;

/** A full-screen incoming call when someone rings the crew for a break. */
export function RingOverlay({ breaks, me, now }: { breaks: Break[]; me: string; now: number }) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false); // ignores taps meant for what was under it as it pops up
  const ringing = breaks.find(
    (b) =>
      b.ring &&
      b.host.id !== me &&
      Date.now() - Date.parse(b.createdAt) < RINGS_MS &&
      !b.going.some((p) => p.id === me) &&
      !b.skipping.some((p) => p.id === me) &&
      !dismissed.has(b.id) &&
      !["done", "off"].includes(phaseOf(b, now)),
  );

  useEffect(() => {
    if (!ringing) return;
    setArmed(false);
    const arm = setTimeout(() => setArmed(true), 900);
    const stop = startRingtone();
    const left = RINGS_MS - (Date.now() - Date.parse(ringing.createdAt));
    const t = setTimeout(() => setDismissed((d) => new Set(d).add(ringing.id)), Math.max(left, 0));
    return () => {
      stop();
      clearTimeout(t);
      clearTimeout(arm);
    };
  }, [ringing?.id]);

  if (!ringing) return null;
  const kind = KINDS[ringing.kind];
  const answer = async (a: "in" | "out") => {
    if (!armed) return;
    setBusy(true);
    setDismissed((d) => new Set(d).add(ringing.id));
    try {
      await api(`/breaks/${ringing.id}/answer`, { body: { answer: a } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-label={`${ringing.host.name} is calling`}
      className={`${kind.cls} fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-14 text-white`}
      style={{ background: "linear-gradient(160deg, var(--k1), var(--k2) 60%, #1e1b4b)" }}
    >
      <div className="cc-pop flex flex-col items-center gap-2 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] opacity-80">Incoming break call</p>
        <h2 className="cc-font-display text-4xl font-extrabold leading-tight">{ringing.host.name} is calling</h2>
        <p className="text-lg opacity-90">for a {kind.title.toLowerCase()}</p>
      </div>
      <div className="relative flex size-40 items-center justify-center rounded-full bg-white/20 cc-ringing">
        <span className="flex size-32 items-center justify-center rounded-full bg-white/90 shadow-xl">
          <img src={kind.art} alt={kind.title} className="size-24 object-contain cc-shake" />
        </span>
      </div>
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="flex items-center gap-2">
          <Avatar name={ringing.host.name} size={32} />
          <span className="text-base font-semibold">{whenText(ringing, now)}</span>
        </div>
        {ringing.place && (
          <p className="flex items-center gap-1 opacity-90">
            <MapPin className="size-4" />
            {ringing.place}
          </p>
        )}
        {ringing.note && <p className="max-w-xs opacity-90">"{ringing.note}"</p>}
      </div>
      <div className="flex w-full max-w-xs items-center justify-between">
        <button
          disabled={busy}
          onClick={() => answer("out")}
          className="flex flex-col items-center gap-2 text-sm font-semibold"
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-red-500 shadow-lg transition active:scale-90">
            <PhoneOff className="size-7" />
          </span>
          Not now
        </button>
        <button
          disabled={busy}
          onClick={() => answer("in")}
          className="flex flex-col items-center gap-2 text-sm font-semibold"
        >
          <span className="flex size-16 animate-bounce items-center justify-center rounded-full bg-green-500 shadow-lg transition active:scale-90">
            <Phone className="size-7" />
          </span>
          I'm coming
        </button>
      </div>
    </div>
  );
}

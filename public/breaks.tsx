import { useState, type FormEvent } from "react";
import { Button, Input } from "@blob/ui";
import { Check, MapPin, MessageCircle, PhoneCall, Send, X, History } from "lucide-react";
import { KINDS, names, phaseOf, send, errorText, whenText, clock, type Break } from "./shared.tsx";
import { ArtTile, Avatar, AvatarStack, Pill, SectionTitle, type PillTone } from "./ui.tsx";

const QUICK = ["On my way", "5 min late", "Save me a seat", "Order one for me", "Can't today"];

export function statusPill(b: Break, now: number): { tone: PillTone; text: string; live?: boolean } {
  const phase = phaseOf(b, now);
  if (phase === "off") return { tone: "off", text: "Called off" };
  if (phase === "done") return { tone: "off", text: "Done" };
  if (phase === "now") return { tone: "on", text: "Happening now", live: true };
  if (phase === "on") return { tone: "on", text: "It's on" };
  return { tone: "wait", text: `Needs ${b.minPeople - b.going.length} more` };
}

function Chat({ b, me }: { b: Break; me: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const post = async (value: string) => {
    if (!value.trim()) return;
    setError("");
    try {
      await send("POST", `/api/breaks/${b.id}/messages`, { text: value });
      setText("");
    } catch (error) {
      setError(errorText(error));
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    post(text);
  };
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-muted/60 p-3">
      {b.messages.length > 0 && (
        <ul className="flex max-h-56 flex-col gap-2 overflow-y-auto">
          {b.messages.map((m, i) => {
            const mine = m.user === me;
            return (
              <li key={i} className={`cc-pop flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                {!mine && <Avatar name={m.name} size={24} />}
                <span
                  className={`max-w-[75%] rounded-2xl px-3 py-1.5 text-ui-sm ${
                    mine ? `${KINDS[b.kind].cls} cc-grad rounded-br-md` : "rounded-bl-md bg-card"
                  }`}
                >
                  {!mine && <span className="block text-[11px] font-bold opacity-70">{m.name}</span>}
                  {m.text}
                  <span className="ml-2 text-[10px] opacity-60">{clock(m.at)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <button key={q} type="button" className="cc-chip" onClick={() => post(q)}>
            {q}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <Input value={text} placeholder="Say something to the crew" onChange={(e) => setText(e.target.value)} />
        <Button size="icon" type="submit" aria-label="Send" disabled={!text.trim()}>
          <Send />
        </Button>
      </form>
      {error && <p className="text-ui-sm text-destructive">{error}</p>}
    </div>
  );
}

export function BreakCard({ b, me, now }: { b: Break; me: string; now: number }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"in" | "out" | "cancel" | null>(null);
  const [chat, setChat] = useState(false);
  const kind = KINDS[b.kind];
  const pill = statusPill(b, now);
  const mine = b.going.some((p) => p.user === me) ? "in" : b.skipping.some((p) => p.user === me) ? "out" : null;
  const isHost = b.host === me;
  const act = async (what: "in" | "out" | "cancel") => {
    setBusy(what);
    setError("");
    try {
      if (what === "cancel") await send("POST", `/api/breaks/${b.id}/cancel`);
      else await send("POST", `/api/breaks/${b.id}/answer`, { answer: what });
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(null);
    }
  };
  const progress = Math.min(1, b.going.length / b.minPeople);

  return (
    <article className={`${kind.cls} cc-vcard cc-vcard-accent cc-pop flex flex-col gap-3 p-4`}>
      <div className="flex items-start gap-3">
        <ArtTile src={kind.art} cls={kind.cls} size={56} />
        <div className="flex min-w-0 flex-auto flex-col gap-0.5">
          <h3 className="cc-font-display truncate text-lg font-bold leading-tight">
            {kind.title} with {isHost ? "you" : b.hostName}
          </h3>
          <p className="cc-ink text-ui-sm font-semibold tabular-nums">{whenText(b, now)}</p>
          {b.place && (
            <a
              className="flex items-center gap-1 text-ui-sm text-muted-foreground hover:underline"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.place)}`}
              target="_blank"
            >
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{b.place}</span>
            </a>
          )}
        </div>
        <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
          <Pill tone={pill.tone} live={pill.live}>
            {pill.text}
          </Pill>
          {b.ring && (
            <span className="cc-ink flex items-center gap-1 text-[11px] font-semibold">
              <PhoneCall className="size-3" />
              Rang everyone
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 sm:hidden">
        <Pill tone={pill.tone} live={pill.live}>
          {pill.text}
        </Pill>
        {b.ring && (
          <span className="cc-ink flex items-center gap-1 text-[11px] font-semibold">
            <PhoneCall className="size-3" />
            Rang everyone
          </span>
        )}
      </div>
      {b.note && <p className="text-ui-sm">"{b.note}"</p>}
      <div className="flex items-center gap-3">
        <AvatarStack people={b.going} />
        <div className="flex min-w-0 flex-auto flex-col gap-1">
          <span className="truncate text-ui-sm">
            {b.going.length ? `${names(b.going, me)} in` : "No one yet"}
            <span className="text-muted-foreground">{`, ${b.going.length} of ${b.minPeople}`}</span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-muted">
            <span className="cc-grad block h-full rounded-full transition-all duration-500" style={{ width: `${progress * 100}%` }} />
          </span>
        </div>
      </div>
      {b.skipping.length > 0 && <p className="text-ui-xs text-muted-foreground">Skipping: {names(b.skipping, me)}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {mine === "in" ? (
          <Button size="sm" variant="secondary" pending={busy === "out"} onClick={() => act("out")}>
            <X />
            Can't make it
          </Button>
        ) : (
          <>
            <button
              disabled={busy !== null}
              onClick={() => act("in")}
              className={`${kind.cls} cc-grad cc-tile flex items-center gap-1.5 px-4 py-2 text-sm font-bold`}
            >
              <Check className="size-4" />
              I'm in
            </button>
            {mine !== "out" && (
              <Button size="sm" variant="secondary" pending={busy === "out"} onClick={() => act("out")}>
                Skip
              </Button>
            )}
          </>
        )}
        <Button size="sm" variant="ghost" onClick={() => setChat(!chat)} aria-expanded={chat}>
          <MessageCircle />
          Chat{b.messages.length ? ` (${b.messages.length})` : ""}
        </Button>
        {isHost && (
          <Button size="sm" variant="ghost" className="ml-auto" pending={busy === "cancel"} onClick={() => act("cancel")}>
            Call off
          </Button>
        )}
      </div>
      {mine && <p className="cc-ink text-ui-xs font-semibold">{mine === "in" ? "You're in." : "You're skipping this one."}</p>}
      {chat && <Chat b={b} me={me} />}
      {error && (
        <p role="alert" className="text-ui-sm text-destructive">
          {error}
        </p>
      )}
    </article>
  );
}

export function EarlierBreaks({ breaks, me, now }: { breaks: Break[]; me: string; now: number }) {
  if (!breaks.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle cls="k-crew" icon={History} title="Done and called off" />
      <div className="cc-vcard divide-y divide-border">
        {breaks.map((b) => {
          const kind = KINDS[b.kind];
          return (
            <div key={b.id} className="flex items-center gap-3 px-4 py-3">
              <ArtTile src={kind.art} cls={kind.cls} size={36} />
              <div className="min-w-0 flex-auto">
                <p className="truncate text-ui-sm font-semibold">
                  {kind.title} with {b.host === me ? "you" : b.hostName}
                </p>
                <p className="text-ui-xs text-muted-foreground">
                  {whenText(b, now)}
                  {b.going.length ? `, ${b.going.length} went` : ""}
                </p>
              </div>
              <Pill tone="off">{statusPill(b, now).text}</Pill>
            </div>
          );
        })}
      </div>
    </section>
  );
}

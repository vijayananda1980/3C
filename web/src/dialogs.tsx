import { useEffect, useState, type FormEvent } from "react";
import { api, errorText } from "./api";
import { KINDS } from "./lib";
import type { Crew, Kind } from "./types";
import { ErrorText, Field, Seg, Sheet, Switch } from "./ui";

const WHEN = ["0", "5", "10", "15", "30"].map((v) => ({ value: v, label: v === "0" ? "Now" : `${v} min` }));
const PEOPLE = ["2", "3", "4", "5"].map((v) => ({ value: v, label: v === "5" ? "5+" : v }));
const KIND_OPTIONS = (Object.keys(KINDS) as Kind[]).map((k) => ({
  value: k,
  label: (
    <>
      <img src={KINDS[k].art} alt="" className="size-5 object-contain" />
      {KINDS[k].label}
    </>
  ),
}));

export type Preset = { kind?: Kind; place?: string } | null;

export function CallBreak({ crew, preset, onClose, onCalled }: { crew: Crew; preset: Preset; onClose: () => void; onCalled: (text: string) => void }) {
  const [kind, setKind] = useState<Kind>("chai");
  const [ring, setRing] = useState(true);
  const [when, setWhen] = useState("0");
  const [people, setPeople] = useState("2");
  const [place, setPlace] = useState(crew.spot);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!preset) return;
    setPlace(preset.place ?? crew.spot);
    setKind(preset.kind ?? "chai");
    setNote("");
    setError("");
  }, [preset, crew.spot]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api(`/crews/${crew.id}/breaks`, { body: { kind, inMinutes: Number(when), minPeople: Number(people), place, note, ring } });
      onClose();
      onCalled(`${KINDS[kind].title} called${when === "0" ? " for now" : ` in ${when} min`}.${ring ? ` Ringing everyone in ${crew.name}.` : ""} It's on once ${people} are in.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={preset !== null} onClose={onClose} title="Call a break" description={`Everyone in ${crew.name} gets it and answers in or out.`}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <Field label="What">
          <Seg label="Kind of break" value={kind} options={KIND_OPTIONS} onChange={setKind} />
        </Field>
        <Field label="When">
          <Seg label="When" value={when} options={WHEN} onChange={setWhen} />
        </Field>
        <Field label="It's on when this many are in">
          <Seg label="People needed" value={people} options={PEOPLE} onChange={setPeople} />
        </Field>
        <Field label="Where">
          <input className="cc-input" value={place} maxLength={80} placeholder="Tea stall, terrace, canteen" onChange={(e) => setPlace(e.target.value)} />
        </Field>
        <Field label="Note">
          <input className="cc-input" value={note} maxLength={200} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-3 py-2.5 text-ui-sm">
          <span>
            <span className="block font-semibold">Ring everyone</span>
            <span className="text-muted-foreground">Their phones ring like a call, even when locked.</span>
          </span>
          <Switch label="Ring everyone" checked={ring} onChange={setRing} />
        </div>
        <ErrorText>{error}</ErrorText>
        <button type="submit" disabled={saving} className={`${KINDS[kind].cls} cc-grad cc-tile px-4 py-3 text-sm font-bold`}>
          {saving ? "Calling…" : `Call ${KINDS[kind].title.toLowerCase()}`}
        </button>
      </form>
    </Sheet>
  );
}

export function CrewDialog({ mode, initialCode, sampleCode, onClose, onDone }: {
  mode: "new" | "join" | null;
  initialCode?: string;
  sampleCode?: string | null;
  onClose: () => void;
  onDone: (crewId: string, text: string) => void;
}) {
  const [name, setName] = useState("");
  const [spot, setSpot] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setName("");
    setSpot("");
    setCode(initialCode ?? "");
    setError("");
  }, [mode, initialCode]);

  const join = async (value: string) => {
    const r = await api<{ crew: Crew }>("/crews/join", { body: { code: value } });
    onDone(r.crew.id, `You joined ${r.crew.name}.`);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (mode === "new") {
        const r = await api<{ crew: Crew }>("/crews", { body: { name, spot } });
        onDone(r.crew.id, `${r.crew.name} is ready. Share code ${r.crew.code} so friends can join.`);
      } else await join(code);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={mode !== null}
      onClose={onClose}
      title={mode === "new" ? "New crew" : "Join a crew"}
      description={mode === "new" ? "A crew is your friends, colleagues, or pals. You'll get a code to share with them." : "Type the code a friend shared with you."}
    >
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {mode === "new" ? (
          <>
            <Field label="Crew name">
              <input className="cc-input" autoFocus required maxLength={60} value={name} placeholder="Office gang" onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Usual spot">
              <input className="cc-input" value={spot} maxLength={80} placeholder="Tea stall near Gate 2" onChange={(e) => setSpot(e.target.value)} />
            </Field>
          </>
        ) : (
          <Field label="Invite code">
            <input className="cc-input uppercase tracking-widest" autoFocus required maxLength={12} value={code} placeholder="CHAI01" onChange={(e) => setCode(e.target.value)} />
          </Field>
        )}
        <ErrorText>{error}</ErrorText>
        <button type="submit" disabled={saving || (mode === "new" ? !name.trim() : !code.trim())} className="k-chai cc-grad cc-tile px-4 py-3 text-sm font-bold">
          {saving ? "One moment…" : mode === "new" ? "Make crew" : "Join"}
        </button>
        {mode === "join" && sampleCode && (
          <button type="button" className="text-ui-sm text-muted-foreground underline" onClick={() => join(sampleCode).catch((e) => setError(errorText(e)))}>
            Just looking? Try the sample crew ({sampleCode})
          </button>
        )}
      </form>
    </Sheet>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import {
  Button,
  Input,
  Switch,
  SegmentedControl,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@blob/ui";
import { KINDS, send, errorText, type Crew, type Kind } from "./shared.tsx";

const WHEN = [
  { value: "0", label: "Now" },
  { value: "5", label: "5 min" },
  { value: "10", label: "10 min" },
  { value: "15", label: "15 min" },
  { value: "30", label: "30 min" },
];
const PEOPLE = [
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
  { value: "5", label: "5+" },
];
const KIND_OPTIONS = (Object.keys(KINDS) as Kind[]).map((k) => ({
  value: k,
  label: (
    <span className="inline-flex items-center gap-1.5">
      <img src={KINDS[k].art} alt="" className="size-5 object-contain" />
      {KINDS[k].label}
    </span>
  ),
}));

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-2 text-ui-sm">
    <span className="text-muted-foreground">{label}</span>
    {children}
  </div>
);

export type Preset = { kind?: Kind; place?: string } | null;

export function CallBreak({
  crew,
  preset,
  onClose,
  onCalled,
}: {
  crew: Crew;
  preset: Preset;
  onClose: () => void;
  onCalled: (text: string) => void;
}) {
  const open = preset !== null;
  const onOpenChange = (o: boolean) => !o && onClose();
  const [kind, setKind] = useState<Kind>("chai");
  const [ring, setRing] = useState(true);
  const [when, setWhen] = useState("0");
  const [people, setPeople] = useState("2");
  const [place, setPlace] = useState(crew.spot);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setPlace(preset?.place ?? crew.spot);
      setKind(preset?.kind ?? "chai");
      setNote("");
      setError("");
    }
  }, [open, preset, crew.spot]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await send("POST", "/api/breaks", {
        crew: crew.id,
        kind,
        minutes: Number(when),
        minPeople: Number(people),
        place,
        note,
        ring,
      });
      onClose();
      onCalled(
        `${KINDS[kind].title} called${when === "0" ? " for now" : ` in ${when} min`}.${ring ? " Ringing everyone in " + crew.name + "." : ""} It's on once ${people} are in.`,
      );
    } catch (error) {
      setError(errorText(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Call a break</DialogTitle>
          <DialogDescription>Everyone in {crew.name} gets it and answers in or out.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Field label="What">
            <SegmentedControl ariaLabel="Kind of break" value={kind} options={KIND_OPTIONS} onValueChange={setKind} />
          </Field>
          <Field label="When">
            <SegmentedControl ariaLabel="When" value={when} options={WHEN} onValueChange={setWhen} />
          </Field>
          <Field label="It's on when this many are in">
            <SegmentedControl ariaLabel="People needed" value={people} options={PEOPLE} onValueChange={setPeople} />
          </Field>
          <label className="flex flex-col gap-2 text-ui-sm">
            <span className="text-muted-foreground">Where</span>
            <Input value={place} placeholder="Tea stall, terrace, canteen" onChange={(e) => setPlace(e.target.value)} />
          </label>
          <label className="flex flex-col gap-2 text-ui-sm">
            <span className="text-muted-foreground">Note</span>
            <Input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-3 py-2.5 text-ui-sm">
            <span>
              <span className="block font-semibold">Ring everyone</span>
              <span className="text-muted-foreground">Their app rings like a phone call until they answer.</span>
            </span>
            <Switch aria-label="Ring everyone" checked={ring} onCheckedChange={setRing} />
          </label>
          {error && (
            <p role="alert" className="text-ui-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <button
              type="submit"
              disabled={saving}
              className={`${KINDS[kind].cls} cc-grad cc-tile flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold sm:w-auto`}
            >
              {saving ? "Calling…" : `Call ${KINDS[kind].title.toLowerCase()}`}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CrewDialog({
  mode,
  initialCode,
  onClose,
  onDone,
}: {
  mode: "new" | "join" | null;
  initialCode?: string;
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

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (mode === "new") {
        const made = await send("POST", "/api/crews", { name, spot });
        onDone(made.id ?? "", `${name} is ready. Share code ${made.code} so friends can join.`);
      } else {
        const joined = await send("POST", "/api/crews/join", { code });
        onDone(joined.id ?? "", `You joined ${joined.name}.`);
      }
    } catch (error) {
      setError(errorText(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={mode !== null} onOpenChange={(open: boolean) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "new" ? "New crew" : "Join a crew"}</DialogTitle>
          <DialogDescription>
            {mode === "new"
              ? "A crew is your friends, colleagues, or pals. You'll get a code to share with them."
              : "Type the code a friend shared with you."}
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          {mode === "new" ? (
            <>
              <label className="flex flex-col gap-2 text-ui-sm">
                <span className="text-muted-foreground">Crew name</span>
                <Input autoFocus required value={name} placeholder="Office gang" onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="flex flex-col gap-2 text-ui-sm">
                <span className="text-muted-foreground">Usual spot</span>
                <Input value={spot} placeholder="Tea stall near Gate 2" onChange={(e) => setSpot(e.target.value)} />
              </label>
            </>
          ) : (
            <label className="flex flex-col gap-2 text-ui-sm">
              <span className="text-muted-foreground">Invite code</span>
              <Input
                autoFocus
                required
                value={code}
                placeholder="CHAI01"
                className="uppercase tracking-widest"
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="text-ui-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" pending={saving} disabled={mode === "new" ? !name.trim() : !code.trim()}>
              {mode === "new" ? "Make crew" : "Join"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

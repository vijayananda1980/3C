import { useEffect, useState, type FormEvent } from "react";
import { Button, Input, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@blob/ui";
import { CalendarDays, Check, ExternalLink, MapPin, Navigation, Ticket, X } from "lucide-react";
import { dayTime, directions, names, rupees, send, errorText, type Crew, type Plan, type Place } from "./shared.tsx";
import { AvatarStack, IconTile, Pill } from "./ui.tsx";

export type PlanPreset = Partial<Pick<Place, "name" | "kind" | "address" | "lat" | "lon" | "website">> | null;

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="flex flex-col gap-1.5 text-ui-sm">
    <span className="text-muted-foreground">{label}</span>
    {children}
  </label>
);
const pad = (n: number) => String(n).padStart(2, "0");

export function PlanDialog({ crew, preset, onClose, onMade }: { crew: Crew; preset: PlanPreset; onClose: () => void; onMade: (text: string) => void }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("19:00");
  const [tickets, setTickets] = useState("4");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!preset) return;
    const d = new Date();
    if (d.getHours() >= 18) d.setDate(d.getDate() + 1); // too late for tonight: tomorrow evening
    setName(preset.name ?? "");
    setDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    setTime("19:00");
    setNote("");
    setError("");
  }, [preset]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const startAt = new Date(`${date}T${time}`).toISOString();
      await send("POST", "/api/plans", {
        crew: crew.id,
        hubName: name,
        hubKind: preset?.kind ?? "",
        hubAddress: preset?.address ?? "",
        hubLat: preset?.lat ?? null,
        hubLon: preset?.lon ?? null,
        hubWebsite: preset?.website ?? "",
        startAt,
        tickets: Number(tickets),
        note,
      });
      onClose();
      onMade(`Outing to ${name} is up. Your crew can say they're in, then book the tickets.`);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={preset !== null} onOpenChange={(o: boolean) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Plan an outing</DialogTitle>
          <DialogDescription>Movie, bowling, a mall run. Your crew says who's in, then someone books.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field label="Where">
            <Input required value={name} placeholder="PVR Cinemas, Funcity, Inorbit Mall" onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Time">
              <Input required type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>
          <Field label="Tickets needed">
            <Input type="number" min={1} max={50} value={tickets} onChange={(e) => setTickets(e.target.value)} />
          </Field>
          <Field label="Note">
            <Input value={note} placeholder="Which movie, dinner after?" onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error && <p className="text-ui-sm text-destructive">{error}</p>}
          <DialogFooter>
            <button type="submit" disabled={saving || !name.trim()} className="k-ticket cc-grad cc-tile flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold sm:w-auto">
              <Ticket className="size-4" />
              {saving ? "Posting…" : "Post outing"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BookDialog({ plan, area, open, onClose }: { plan: Plan; area: string; open: boolean; onClose: () => void }) {
  const [ref, setRef] = useState("");
  const [price, setPrice] = useState("");
  const [tickets, setTickets] = useState(String(Math.max(plan.tickets, plan.going.length, 1)));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const q = encodeURIComponent(`${plan.hubName} ${area}`);
  const sites = [
    { name: "BookMyShow", href: `https://in.bookmyshow.com/explore/home`, note: "Movies, plays, events" },
    { name: "District by Zomato", href: `https://www.district.in/`, note: "Movies, events, dining" },
    { name: "Paytm Movies", href: `https://paytm.com/movies`, note: "Movie tickets" },
    { name: `${plan.hubName} tickets`, href: plan.hubWebsite || `https://www.google.com/search?q=book+tickets+${q}`, note: "Their own site or search" },
  ];
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await send("POST", `/api/plans/${plan.id}/book`, { bookingRef: ref, priceEach: price === "" ? null : Number(price), tickets: Number(tickets) });
      onClose();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Book tickets for {plan.hubName}</DialogTitle>
          <DialogDescription>Pick seats and pay on a booking site, then save the booking here so the crew sees it.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {sites.map((s) => (
            <a key={s.name} href={s.href} target="_blank" className="k-ticket cc-vcard flex flex-col gap-0.5 p-3 transition hover:-translate-y-0.5">
              <span className="cc-ink flex items-center gap-1 text-ui-sm font-bold">
                {s.name}
                <ExternalLink className="size-3" />
              </span>
              <span className="text-ui-xs text-muted-foreground">{s.note}</span>
            </a>
          ))}
        </div>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <Field label="Tickets">
              <Input type="number" min={1} value={tickets} onChange={(e) => setTickets(e.target.value)} />
            </Field>
            <Field label="Price each">
              <Input type="number" min={0} value={price} placeholder="250" onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field label="Booking ID">
              <Input value={ref} placeholder="Optional" onChange={(e) => setRef(e.target.value)} />
            </Field>
          </div>
          {error && <p className="text-ui-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" pending={saving}>
              <Check />
              Save booking
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PlanCard({ plan, me, area }: { plan: Plan; me: string; area: string }) {
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState("");
  const mine = plan.going.some((p) => p.user === me) ? "in" : plan.skipping.some((p) => p.user === me) ? "out" : null;
  const act = async (path: string, body?: unknown) => {
    setError("");
    try {
      await send("POST", `/api/plans/${plan.id}/${path}`, body);
    } catch (error) {
      setError(errorText(error));
    }
  };
  const cancelled = plan.status === "cancelled";
  const booked = plan.status === "booked";
  const total = plan.priceEach !== null ? plan.priceEach * plan.tickets : null;

  return (
    <article className="k-ticket cc-vcard cc-vcard-accent cc-pop flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <IconTile icon={Ticket} cls="k-ticket" />
        <div className="min-w-0 flex-auto">
          <h3 className="cc-font-display truncate text-lg font-bold leading-tight">{plan.hubName}</h3>
          <p className="cc-ink flex items-center gap-1 text-ui-sm font-semibold">
            <CalendarDays className="size-3.5" />
            {dayTime(plan.startAt)}
          </p>
          <p className="truncate text-ui-xs text-muted-foreground">
            {[plan.hubKind, plan.hubAddress].filter(Boolean).join(", ") || `Planned by ${plan.hostName}`}
          </p>
        </div>
        <Pill tone={cancelled ? "off" : booked ? "booked" : "wait"}>{cancelled ? "Cancelled" : booked ? "Booked" : "Planning"}</Pill>
      </div>
      {plan.note && <p className="text-ui-sm">"{plan.note}"</p>}
      <div className="flex items-center gap-3">
        <AvatarStack people={plan.going} />
        <span className="text-ui-sm">
          {plan.going.length ? `${names(plan.going, me)} in` : "No one yet"}
          <span className="text-muted-foreground">{`, ${plan.tickets} tickets`}</span>
        </span>
      </div>
      {booked && (
        <div className="rounded-2xl bg-muted/60 p-3 text-ui-sm">
          <span className="font-semibold">Booked by {plan.bookedByName}</span>
          {plan.bookingRef && <span>, booking ID {plan.bookingRef}</span>}
          {total !== null && (
            <span className="block text-muted-foreground">
              {plan.tickets} x {rupees(plan.priceEach!)} = {rupees(total)}. Each person pays {rupees(plan.priceEach!)}.
            </span>
          )}
        </div>
      )}
      {!cancelled && (
        <div className="flex flex-wrap items-center gap-2">
          {mine !== "in" ? (
            <button onClick={() => act("answer", { answer: "in" })} className="k-ticket cc-grad cc-tile flex items-center gap-1.5 px-4 py-2 text-sm font-bold">
              <Check className="size-4" />
              I'm in
            </button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => act("answer", { answer: "out" })}>
              <X />
              Can't come
            </Button>
          )}
          {!booked && (
            <Button size="sm" variant="secondary" onClick={() => setBooking(true)}>
              <Ticket />
              Book tickets
            </Button>
          )}
          {plan.hubLat !== null && plan.hubLon !== null ? (
            <a href={directions(plan.hubLat, plan.hubLon)} target="_blank" className="cc-chip flex items-center gap-1">
              <Navigation className="size-3.5" />
              Directions
            </a>
          ) : (
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(plan.hubName)}`} target="_blank" className="cc-chip flex items-center gap-1">
              <MapPin className="size-3.5" />
              Map
            </a>
          )}
          {plan.host === me && (
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => act("cancel")}>
              Cancel
            </Button>
          )}
        </div>
      )}
      {error && <p className="text-ui-sm text-destructive">{error}</p>}
      <BookDialog plan={plan} area={area} open={booking} onClose={() => setBooking(false)} />
    </article>
  );
}

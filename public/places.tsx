import { useEffect, useState, type FormEvent } from "react";
import { Button, Input, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, LoadingMark } from "@blob/ui";
import {
  Coffee, Drama, Film, Gamepad2, IceCreamCone, Landmark, LocateFixed, MapPin, Navigation, Pizza, RefreshCw,
  Search, ShoppingBag, Ticket, UtensilsCrossed, type LucideIcon,
} from "lucide-react";
import { metres, directions, send, errorText, type Crew, type Place } from "./shared.tsx";
import { IconTile } from "./ui.tsx";

const ICONS: Record<string, { icon: LucideIcon; cls: string }> = {
  Restaurant: { icon: UtensilsCrossed, cls: "k-food" },
  Cafe: { icon: Coffee, cls: "k-chai" },
  "Fast food": { icon: Pizza, cls: "k-ticket" },
  "Food court": { icon: UtensilsCrossed, cls: "k-chitchat" },
  "Ice cream": { icon: IceCreamCone, cls: "k-chitchat" },
  Cinema: { icon: Film, cls: "k-fun" },
  Theatre: { icon: Drama, cls: "k-chitchat" },
  "Arts centre": { icon: Drama, cls: "k-chutta" },
  Mall: { icon: ShoppingBag, cls: "k-ticket" },
  "Gaming arcade": { icon: Gamepad2, cls: "k-chutta" },
  Bowling: { icon: Gamepad2, cls: "k-huddle" },
};
const look = (kind: string) => ICONS[kind] ?? { icon: Landmark, cls: "k-crew" };

/** Where "nearby" is measured from, shared by the whole crew. */
export function LocationBar({ crew }: { crew: Crew }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ name: string; lat: number; lon: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (lat: number, lon: number, area?: string) => {
    setBusy(true);
    setError("");
    try {
      await send("POST", `/api/crews/${crew.id}/location`, { lat, lon, area });
      setOpen(false);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  const here = () => {
    setError("");
    if (!navigator.geolocation) return setError("This browser can't share its location. Search for your area instead.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => save(p.coords.latitude, p.coords.longitude),
      () => {
        setBusy(false);
        setError("Location is blocked. Search for your area instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  const search = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`).then((r) => r.json());
      setResults(res.results ?? []);
      if (!res.results?.length) setError(res.error ?? "Nothing found. Try a nearby landmark or area name.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button onClick={() => setOpen(true)} className="cc-vcard flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-accent">
        <IconTile icon={MapPin} cls="k-food" size={36} />
        <span className="min-w-0 flex-auto">
          <span className="block text-ui-xs text-muted-foreground">Showing places near</span>
          <span className="block truncate font-semibold">{crew.area || "Set your crew's location"}</span>
        </span>
        <span className="cc-ink k-food text-ui-sm font-bold">Change</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Where's the crew?</DialogTitle>
            <DialogDescription>Everyone in {crew.name} sees places near here.</DialogDescription>
          </DialogHeader>
          <button onClick={here} disabled={busy} className="k-food cc-grad cc-tile flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold">
            <LocateFixed className="size-4" />
            Use my current location
          </button>
          <form onSubmit={search} className="flex gap-2">
            <Input value={q} placeholder="Area, office, or landmark" onChange={(e) => setQ(e.target.value)} />
            <Button type="submit" variant="secondary" pending={busy} disabled={q.trim().length < 2}>
              <Search />
              Search
            </Button>
          </form>
          {results.length > 0 && (
            <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
              {results.map((r, i) => (
                <li key={i}>
                  <button className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-ui-sm hover:bg-accent" onClick={() => save(r.lat, r.lon, r.name.split(",").slice(0, 2).join(","))}>
                    <MapPin className="size-4 shrink-0 text-muted-foreground" />
                    {r.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {error && <p className="text-ui-sm text-destructive">{error}</p>}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PlacesView({
  crew,
  type,
  onBreakHere,
  onPlanHere,
}: {
  crew: Crew;
  type: "food" | "fun";
  onBreakHere: (place: Place) => void;
  onPlanHere: (place: Place) => void;
}) {
  const [data, setData] = useState<{ places?: Place[]; error?: string } | null>(null);
  const [filter, setFilter] = useState("All");
  const [q, setQ] = useState("");
  const load = (fresh = false) => {
    setData(null);
    fetch(`/api/places?type=${type}&crew=${crew.id}${fresh ? "&fresh=1" : ""}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ error: "Couldn't load places. Check your connection." }));
  };
  useEffect(() => {
    if (crew.lat !== null) load();
  }, [crew.id, crew.lat, crew.lon, type]);

  const places = data?.places ?? [];
  const kinds = ["All", ...Array.from(new Set(places.map((p) => p.kind)))];
  const shown = places.filter((p) => (filter === "All" || p.kind === filter) && p.name.toLowerCase().includes(q.toLowerCase()));
  const mapsSearch = `https://www.google.com/maps/search/${type === "food" ? "restaurants" : "things+to+do"}/@${crew.lat},${crew.lon},15z`;

  return (
    <div className="flex flex-col gap-4">
      <LocationBar crew={crew} />
      {crew.lat === null ? null : !data ? (
        <div className="flex min-h-40">
          <LoadingMark label={type === "food" ? "Finding food nearby" : "Finding fun nearby"} />
        </div>
      ) : data.error ? (
        <div className="cc-vcard flex flex-col items-start gap-3 p-4">
          <p className="text-ui-sm">{data.error}</p>
          <Button size="sm" variant="secondary" onClick={() => load(true)}>
            <RefreshCw />
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Input value={q} placeholder={type === "food" ? "Search restaurants and cafes" : "Search cinemas, malls, games"} onChange={(e) => setQ(e.target.value)} />
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {kinds.map((k) => (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  data-active={filter === k}
                  className={`cc-chip cc-navbtn shrink-0 ${type === "food" ? "k-food" : "k-fun"}`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {shown.map((p) => {
              const l = look(p.kind);
              return (
                <article key={p.id} className={`${l.cls} cc-vcard cc-pop flex flex-col gap-3 p-4`}>
                  <div className="flex items-start gap-3">
                    <IconTile icon={l.icon} cls={l.cls} size={40} />
                    <div className="min-w-0 flex-auto">
                      <h3 className="truncate font-semibold">{p.name}</h3>
                      <p className="truncate text-ui-xs text-muted-foreground">
                        <span className="cc-ink font-semibold">{p.kind}</span>
                        {p.detail ? `, ${p.detail}` : ""}
                      </p>
                    </div>
                    <span className="cc-tint shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums">{metres(p.distance)}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {type === "food" ? (
                      <button onClick={() => onBreakHere(p)} className={`${l.cls} cc-grad cc-tile flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold`}>
                        <UtensilsCrossed className="size-3.5" />
                        Eat here with crew
                      </button>
                    ) : (
                      <button onClick={() => onPlanHere(p)} className={`${l.cls} cc-grad cc-tile flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold`}>
                        <Ticket className="size-3.5" />
                        Plan and book
                      </button>
                    )}
                    <a href={directions(p.lat, p.lon)} target="_blank" className="cc-chip flex items-center gap-1">
                      <Navigation className="size-3.5" />
                      Directions
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
          {!shown.length && <p className="text-ui-sm text-muted-foreground">Nothing matches. Try another filter.</p>}
          <p className="text-ui-xs text-muted-foreground">
            From OpenStreetMap.{" "}
            <a className="underline" href={mapsSearch} target="_blank">
              See more on Google Maps
            </a>{" "}
            or{" "}
            <button className="underline" onClick={() => load(true)}>
              refresh
            </button>
            .
          </p>
        </>
      )}
    </div>
  );
}

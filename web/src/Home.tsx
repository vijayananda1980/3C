import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Check, ChevronDown, Coffee, PartyPopper, Plus, Ticket, UsersRound, UtensilsCrossed, Zap } from "lucide-react";
import { api, errorText, getSession, setSession } from "./api";
import { KINDS, isLive, names, notify, phaseOf, whenText, alertsOn } from "./lib";
import { closeSocket } from "./realtime";
import { disablePush, enablePush } from "./push";
import { useCrew } from "./useCrew";
import type { AppConfig, Crew, CrewState, Kind, User } from "./types";
import { CallBreak, CrewDialog, type Preset } from "./dialogs";
import { BreakCard, EarlierBreaks } from "./breaks";
import { CrewTab } from "./crew";
import { Huddle } from "./huddle";
import { RingOverlay } from "./ring";
import { PlacesView } from "./places";
import { PlanCard, PlanDialog, type PlanPreset } from "./plans";
import { Button, SectionTitle, Spinner, Switch } from "./ui";

const TABS = [
  { id: "breaks", label: "Breaks", icon: Coffee, cls: "k-chai" },
  { id: "food", label: "Food", icon: UtensilsCrossed, cls: "k-food" },
  { id: "fun", label: "Fun", icon: Ticket, cls: "k-fun" },
  { id: "crew", label: "Crew", icon: UsersRound, cls: "k-crew" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Pings for breaks others call, and for breaks you joined that just got enough people. */
function useBreakAlerts(state: CrewState | null, me: string, now: number) {
  const seen = useRef<Set<string> | null>(null);
  const on = useRef(new Set<string>());
  useEffect(() => {
    if (!state) return;
    const first = seen.current === null;
    if (first) seen.current = new Set();
    for (const b of state.breaks) {
      const phase = phaseOf(b, now);
      if (!seen.current!.has(b.id)) {
        seen.current!.add(b.id);
        if (!first && isLive(phase) && b.host.id !== me) notify(`${b.host.name} called a ${KINDS[b.kind].title.toLowerCase()}`, `${whenText(b, now)}${b.place ? ` at ${b.place}` : ""}. Are you in?`);
      }
      if ((phase === "on" || phase === "now") && !on.current.has(b.id)) {
        on.current.add(b.id);
        if (!first && b.going.some((p) => p.id === me)) notify(`${KINDS[b.kind].title} is on`, `${names(b.going, me)}, ${whenText(b, now)}`);
      }
    }
  }, [state, me, now]);
  useEffect(() => {
    seen.current = null;
  }, [state?.crew.id]);
}

function Banner({ cls, art, title, text }: { cls: string; art: string; title: string; text: string }) {
  return (
    <section className={`${cls} cc-grad cc-tile relative flex min-h-[132px] items-center overflow-hidden p-5 pr-32 sm:pr-48`}>
      <div className="relative">
        <h2 className="cc-font-display text-2xl font-extrabold leading-tight drop-shadow sm:text-3xl">{title}</h2>
        <p className="mt-1 text-sm font-medium opacity-95">{text}</p>
      </div>
      <img src={art} alt="" className="cc-sticker cc-float absolute -right-2 top-1/2 size-32 -translate-y-1/2 object-contain sm:right-4 sm:size-44" />
    </section>
  );
}

export function Home({ config }: { config: AppConfig | null }) {
  const now = useNow();
  const [me, setMe] = useState<User | null>(null);
  const [crews, setCrews] = useState<Crew[] | null>(null);
  const [crewId, setCrewId] = useState<string | null>(localStorage.getItem("3c.crew"));
  const [tab, setTab] = useState<Tab>("breaks");
  const [preset, setPreset] = useState<Preset>(null);
  const [planPreset, setPlanPreset] = useState<PlanPreset>(null);
  const joinCode = new URLSearchParams(location.search).get("join") ?? undefined;
  const [crewDialog, setCrewDialog] = useState<"new" | "join" | null>(joinCode ? "join" : null);
  const [menu, setMenu] = useState(false);
  const [quick, setQuick] = useState<Kind | null>(null);
  const [alertsShown, setAlertsShown] = useState(alertsOn());
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");

  const loadCrews = useCallback(async () => {
    try {
      const [u, list] = await Promise.all([api<User>("/me"), api<Crew[]>("/crews")]);
      setMe(u);
      setCrews(list);
      setLoadError("");
      setCrewId((id) => (id && list.some((c) => c.id === id) ? id : list[0]?.id ?? null));
    } catch (e) {
      setLoadError(errorText(e));
    }
  }, []);
  useEffect(() => void loadCrews(), [loadCrews]);
  useEffect(() => {
    if (crewId) localStorage.setItem("3c.crew", crewId);
  }, [crewId]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (alertsOn()) void enablePush(config);
  }, [config]);

  const { state, error, reload } = useCrew(crewId);
  const myId = me?.id ?? "";
  useBreakAlerts(state, myId, now);

  const crew = state?.crew ?? crews?.find((c) => c.id === crewId) ?? null;
  const members = state?.members ?? [];
  const myself = members.find((m) => m.id === myId);
  const othersFree = members.filter((m) => m.free && m.id !== myId);
  const breaks = state?.breaks ?? [];
  const live = breaks.filter((b) => isLive(phaseOf(b, now)));
  const earlier = breaks.filter((b) => !isLive(phaseOf(b, now))).reverse();
  const plans = (state?.plans ?? []).filter((p) => p.status !== "cancelled");
  const first = (me?.name ?? "").split(" ")[0];

  const pickCrew = (id: string | null) => {
    setCrewId(id);
    setMenu(false);
    setTab("breaks");
  };
  const setFree = (free: boolean) => crew && api(`/crews/${crew.id}/free`, { body: { free } }).catch((e) => setNotice(errorText(e)));
  const quickCall = async (kind: Kind) => {
    if (!crew) return;
    setQuick(kind);
    try {
      await api(`/crews/${crew.id}/breaks`, { body: { kind, inMinutes: 0, minPeople: 2, ring: true } });
      setNotice(`${KINDS[kind].title} called for now. Ringing everyone in ${crew.name}.`);
    } catch (e) {
      setNotice(errorText(e));
    } finally {
      setQuick(null);
    }
  };
  const turnOnAlerts = async () => {
    if (typeof Notification === "undefined") return setNotice("On iPhone, add the app to your Home Screen first, then turn alerts on in the Crew tab.");
    localStorage.removeItem("alerts");
    const answer = await Notification.requestPermission();
    setAlertsShown(answer === "granted");
    if (answer !== "granted") return setNotice("Alerts are blocked in this browser's site settings.");
    const push = await enablePush(config);
    setNotice(push === "on" ? "Alerts on, even when your phone is locked." : "Alerts on while the app is open.");
  };
  const signOut = async () => {
    await disablePush();
    const s = getSession();
    if (s) await api("/auth/logout", { body: { refreshToken: s.refreshToken }, auth: false }).catch(() => {});
    closeSocket();
    localStorage.removeItem("3c.crew");
    setSession(null);
  };

  if (loadError && !crews)
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-semibold">{loadError}</p>
        <Button onClick={() => void loadCrews()}>Try again</Button>
      </main>
    );
  if (!crews || !me) return <Spinner label="Loading your crews" />;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 pt-4 pb-28 sm:px-6 sm:pb-8">
      <header className="cc-hero cc-hero-art flex flex-col gap-4 p-5 sm:min-h-[300px] sm:justify-between sm:p-7">
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <img src="/icon-192.png" alt="" className="cc-float size-11 shrink-0 rounded-2xl shadow-lg ring-2 ring-white/50 sm:size-14" />
            <div className="min-w-0">
              <h1 className="cc-font-display text-[22px] font-extrabold leading-none drop-shadow sm:text-4xl">Chai, Sutta & Chit Chat</h1>
              <p className="mt-1 hidden text-sm font-semibold opacity-95 drop-shadow sm:block">Tea, smoke, and casual catch ups with your crew</p>
              <p className="mt-1 text-sm opacity-90">{crew ? `${crew.name}, ${othersFree.length + (myself?.free ? 1 : 0)} of ${members.length || crew.memberCount} free now` : "Breaks are better together"}</p>
            </div>
          </div>
          <div className="relative">
            <button aria-label="Switch crew" aria-expanded={menu} onClick={() => setMenu(!menu)} className="flex max-w-44 items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold backdrop-blur transition hover:bg-white/30">
              <UsersRound className="size-4 shrink-0" />
              <span className="truncate">{crew?.name ?? "Crews"}</span>
              <ChevronDown className="size-4 shrink-0" />
            </button>
            {menu && (
              <div className="cc-menu" role="menu">
                {crews.map((c) => (
                  <button key={c.id} role="menuitem" onClick={() => pickCrew(c.id)}>
                    {c.id === crew?.id ? <Check className="size-4" /> : <span className="size-4" />}
                    {c.name}
                  </button>
                ))}
                <hr className="my-1 border-border" />
                <button role="menuitem" onClick={() => (setMenu(false), setCrewDialog("join"))}>Join a crew</button>
                <button role="menuitem" onClick={() => (setMenu(false), setCrewDialog("new"))}>New crew</button>
              </div>
            )}
          </div>
        </div>
        {crew && (
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/20 p-3 backdrop-blur-md sm:max-w-md">
            <div className="min-w-0">
              <p className="font-semibold">Hey {first}, break time?</p>
              <p className="text-sm opacity-90">{othersFree.length ? `${names(othersFree.map((m) => ({ id: m.id, name: m.name })), myId)} ${othersFree.length === 1 ? "is" : "are"} free.` : "Tell your crew you're free."}</p>
            </div>
            <label className="flex items-center gap-2 rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold">
              I'm free
              <Switch label="I'm up for a break" checked={myself?.free ?? false} onChange={(v) => void setFree(v)} />
            </label>
          </div>
        )}
      </header>

      {crew && (
        <nav className="hidden gap-2 sm:flex">
          {TABS.map((t) => (
            <button key={t.id} data-active={tab === t.id} onClick={() => setTab(t.id)} className={`${t.cls} cc-navbtn cc-chip flex items-center gap-1.5 px-4 py-2 text-sm`}>
              <t.icon className="size-4" />
              {t.label}
            </button>
          ))}
          <button onClick={() => setPreset({})} className="k-chai cc-grad cc-tile ml-auto flex items-center gap-1.5 px-4 py-2 text-sm font-bold">
            <Plus className="size-4" />
            Call a break
          </button>
        </nav>
      )}

      {!crew ? (
        <section className="cc-vcard flex flex-col items-center gap-3 p-8 text-center">
          <img src="/art/hero.webp" alt="Friends on a chai break" className="aspect-[3/2] w-full max-w-md rounded-2xl object-cover" />
          <h2 className="cc-font-display text-2xl font-bold">Start your crew</h2>
          <p className="max-w-sm text-ui-sm text-muted-foreground">Make a crew for your friends or office pals, or join one with the code someone shared.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={() => setCrewDialog("new")} className="k-chai cc-grad cc-tile px-4 py-2 text-sm font-bold">New crew</button>
            <Button onClick={() => setCrewDialog("join")}>Join with a code</Button>
          </div>
        </section>
      ) : !state ? (
        error ? (
          <div className="cc-vcard flex flex-col items-start gap-2 p-4">
            <p className="text-ui-sm">{error}</p>
            <Button onClick={() => void reload()}>Try again</Button>
          </div>
        ) : (
          <Spinner label="Loading your crew" />
        )
      ) : tab === "breaks" ? (
        <>
          <section className="grid grid-cols-3 gap-3">
            {(Object.keys(KINDS) as Kind[]).map((k) => {
              const K = KINDS[k];
              return (
                <button key={k} disabled={quick !== null} onClick={() => void quickCall(k)} className={`${K.cls} cc-grad cc-tile relative flex min-h-[150px] flex-col items-start justify-end gap-1 overflow-hidden p-3 text-left sm:min-h-[190px] sm:p-4`}>
                  <img src={K.art} alt="" className={`cc-sticker absolute -top-1 -right-2 size-24 object-contain sm:-top-2 sm:right-0 sm:size-32 ${quick === k ? "cc-shake" : ""}`} />
                  <span className="cc-font-display relative text-lg font-extrabold leading-none drop-shadow sm:text-2xl">{K.label} now</span>
                  <span className="relative hidden text-xs font-medium opacity-95 sm:block">{K.line}. Rings everyone.</span>
                  <span className="relative flex items-center gap-1 text-[11px] font-semibold opacity-90 sm:hidden">
                    <Zap className="size-3" />
                    One tap
                  </span>
                </button>
              );
            })}
          </section>
          {!alertsShown && (
            <button onClick={() => void turnOnAlerts()} className="k-chitchat cc-tint flex items-center gap-2 rounded-2xl px-4 py-3 text-left text-ui-sm font-semibold">
              <Bell className="size-4 shrink-0" />
              Turn on alerts so your phone pings when the crew calls a break.
            </button>
          )}
          <Huddle crewId={state.crew.id} me={me} />
          <section className="flex flex-col gap-3">
            <SectionTitle cls="k-chai" icon={Coffee} title={live.length ? `Breaks happening (${live.length})` : "Breaks happening"} />
            {live.length ? (
              live.map((b) => <BreakCard key={b.id} b={b} me={myId} now={now} />)
            ) : (
              <div className="cc-vcard flex flex-col items-center gap-2 p-6 text-center">
                <div className="flex -space-x-4">
                  {(Object.keys(KINDS) as Kind[]).map((k, i) => (
                    <img key={k} src={KINDS[k].art} alt="" className="cc-float size-16 object-contain" style={{ animationDelay: `${i * 0.4}s` }} />
                  ))}
                </div>
                <p className="font-semibold">No breaks called right now</p>
                <p className="text-ui-sm text-muted-foreground">Tap Chai, Sutta, or Chit Chat above and your crew's phones ring.</p>
              </div>
            )}
          </section>
          <EarlierBreaks breaks={earlier} me={myId} now={now} />
        </>
      ) : tab === "food" ? (
        <>
          <Banner cls="k-food" art="/art/food.webp" title="Hungry? Eat together" text="Restaurants, cafes, and street food near your crew. Pick one and call everyone over." />
          <section className="flex flex-col gap-3">
            <SectionTitle cls="k-food" icon={UtensilsCrossed} title="Food nearby" />
            <PlacesView crew={state.crew} type="food" onChanged={reload} onBreakHere={(p) => setPreset({ kind: "chitchat", place: p.name })} onPlanHere={() => {}} />
          </section>
        </>
      ) : tab === "fun" ? (
        <>
          <Banner cls="k-fun" art="/art/fun.webp" title="Plan a crew outing" text="Movies, bowling, gaming, malls. Say who's in, then book the tickets." />
          <section className="flex flex-col gap-3">
            <SectionTitle
              cls="k-ticket"
              icon={Ticket}
              title="Crew outings"
              action={
                <button onClick={() => setPlanPreset({})} className="k-ticket cc-grad cc-tile flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold">
                  <Plus className="size-3.5" />
                  Plan an outing
                </button>
              }
            />
            {plans.length ? plans.map((p) => <PlanCard key={p.id} plan={p} me={myId} area={state.crew.area} />) : <p className="text-ui-sm text-muted-foreground">No outings yet. Pick a place below and plan one.</p>}
          </section>
          <section className="flex flex-col gap-3">
            <SectionTitle cls="k-fun" icon={PartyPopper} title="Entertainment nearby" />
            <PlacesView crew={state.crew} type="fun" onChanged={reload} onBreakHere={() => {}} onPlanHere={(p) => setPlanPreset(p)} />
          </section>
        </>
      ) : (
        <CrewTab
          crew={state.crew}
          members={members}
          me={me}
          config={config}
          onProfile={(u) => (setMe(u), void reload())}
          onSignOut={() => void signOut()}
          onLeft={() => {
            setNotice(`You left ${state.crew.name}.`);
            setCrewId(null);
            localStorage.removeItem("3c.crew");
            void loadCrews();
          }}
        />
      )}

      {crew && (
        <nav className="cc-bottom-nav fixed inset-x-0 bottom-0 z-40 flex items-center justify-around px-2 pt-2 sm:hidden">
          {TABS.map((t, i) => (
            <span key={t.id} className="contents">
              {i === 2 && (
                <button onClick={() => setPreset({})} aria-label="Call a break" className="k-chai cc-grad cc-tile -mt-6 flex size-14 items-center justify-center rounded-full ring-4 ring-[var(--background)]">
                  <Plus className="size-7" />
                </button>
              )}
              <button data-active={tab === t.id} onClick={() => setTab(t.id)} className={`${t.cls} cc-navbtn flex flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 text-[11px] font-semibold`}>
                <t.icon className="size-5" />
                {t.label}
              </button>
            </span>
          ))}
        </nav>
      )}

      {notice && (
        <div role="status" className="cc-pop fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-2xl bg-foreground px-4 py-3 text-ui-sm font-semibold text-background shadow-xl sm:bottom-6">
          {notice}
        </div>
      )}
      {state && <CallBreak crew={state.crew} preset={preset} onClose={() => setPreset(null)} onCalled={setNotice} />}
      {state && <PlanDialog crew={state.crew} preset={planPreset} onClose={() => setPlanPreset(null)} onMade={(t) => (setNotice(t), setTab("fun"))} />}
      <CrewDialog
        mode={crewDialog}
        initialCode={joinCode}
        sampleCode={config?.sampleCode}
        onClose={() => setCrewDialog(null)}
        onDone={(id, text) => {
          setCrewDialog(null);
          if (joinCode) history.replaceState(null, "", "/");
          void loadCrews().then(() => pickCrew(id));
          setNotice(text);
        }}
      />
      {state && <RingOverlay breaks={state.breaks} me={myId} now={now} />}
    </main>
  );
}

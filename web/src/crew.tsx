import { useEffect, useState } from "react";
import { Copy, Download, LogOut, MessageCircle, Phone, Share2, Smartphone, UsersRound } from "lucide-react";
import { api, errorText } from "./api";
import { alertsOn, clock, telLink, whatsappLink } from "./lib";
import { enablePush, pushSupported } from "./push";
import type { AppConfig, Crew, Member, User } from "./types";
import { Avatar, Button, ErrorText, SectionTitle, Switch } from "./ui";

type InstallPrompt = Event & { prompt: () => Promise<void> };
let installPrompt: InstallPrompt | null = null;
const installListeners = new Set<() => void>();
addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event as InstallPrompt;
  installListeners.forEach((f) => f());
});

function Row({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0 flex-auto">
        <p className="font-semibold">{title}</p>
        <p className="text-ui-xs text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

export function AlertsRow({ config }: { config: AppConfig | null }) {
  const supported = typeof Notification !== "undefined";
  const [on, setOn] = useState(alertsOn());
  const [note, setNote] = useState("");
  const change = async (want: boolean) => {
    setNote("");
    if (!want) {
      localStorage.setItem("alerts", "off");
      return setOn(false);
    }
    localStorage.removeItem("alerts");
    const answer = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    setOn(answer === "granted");
    if (answer !== "granted") return setNote("Alerts are blocked in this browser's site settings.");
    const push = await enablePush(config);
    setNote(push === "on" ? "On, including when your phone is locked." : push === "unavailable" ? "On while the app is open. Locked-phone alerts start once the server's push is set up." : "");
  };
  return (
    <Row
      title="Break alerts"
      description={supported ? note || "A ping when someone calls a break, and when one you joined is on." : "On iPhone, add the app to your Home Screen first, then turn alerts on there."}
    >
      <Switch label="Break alerts" checked={on} disabled={!supported} onChange={(v) => void change(v)} />
    </Row>
  );
}

function InstallRow() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    installListeners.add(f);
    return () => void installListeners.delete(f);
  }, []);
  const installed = matchMedia("(display-mode: standalone)").matches;
  return (
    <Row
      title="Get the app"
      description={installed ? "Installed on this device." : installPrompt ? "Put Chai Break on your home screen like any other app." : "iPhone: in Safari, tap Share, then Add to Home Screen. Android: in Chrome, open the menu, then Install app."}
    >
      {!installed && installPrompt && (
        <Button
          onClick={async () => {
            await installPrompt?.prompt();
            installPrompt = null;
            redraw((n) => n + 1);
          }}
        >
          <Download />
          Install
        </Button>
      )}
    </Row>
  );
}

export function CrewTab({ crew, members, me, config, onLeft, onSignOut, onProfile }: {
  crew: Crew;
  members: Member[];
  me: User;
  config: AppConfig | null;
  onLeft: () => void;
  onSignOut: () => void;
  onProfile: (u: User) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [name, setName] = useState(me.name);
  const [nameNote, setNameNote] = useState("");
  const free = members.filter((m) => m.free);
  const link = `${location.origin}/?join=${crew.code}`;
  const invite = `Join "${crew.name}" on Chai, Sutta & Chit Chat for chai, sutta and chit chat breaks. Open ${link} or use code ${crew.code}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Chai, Sutta & Chit Chat", text: invite });
      else {
        await navigator.clipboard.writeText(invite);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      /* closed the share sheet */
    }
  };
  const saveProfile = async (patch: Partial<Pick<User, "name" | "showPhone">>) => {
    setNameNote("");
    try {
      const u = await api<User>("/me", { method: "PATCH", body: patch });
      onProfile(u);
      setNameNote("Saved.");
    } catch (e) {
      setNameNote(errorText(e));
    }
  };
  const leave = async () => {
    setLeaving(true);
    setError("");
    try {
      await api(`/crews/${crew.id}/leave`, { method: "POST" });
      onLeft();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="k-crew cc-grad cc-tile relative overflow-hidden p-5">
        <p className="text-ui-xs font-semibold uppercase tracking-[0.18em] opacity-80">Invite code</p>
        <p className="cc-font-display text-4xl font-extrabold tracking-[0.2em]">{crew.code}</p>
        <p className="mt-1 text-ui-sm opacity-90">Friends open the link or type this code to join {crew.name}.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={share} className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-indigo-600 transition active:scale-95">
            {"share" in navigator ? <Share2 className="size-4" /> : <Copy className="size-4" />}
            {copied ? "Copied" : "Share invite"}
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(invite)}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full bg-white/20 px-4 py-2 text-sm font-bold transition active:scale-95">
            <MessageCircle className="size-4" />
            WhatsApp
          </a>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle cls="k-crew" icon={UsersRound} title={`Crew, ${free.length} of ${members.length} free`} />
        <div className="cc-vcard divide-y divide-border">
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3 px-4 py-3">
              <span className="relative">
                <Avatar name={m.name} size={40} />
                {m.free && <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-[var(--card)] bg-green-500" />}
              </span>
              <div className="min-w-0 flex-auto">
                <p className="truncate font-semibold">
                  {m.id === me.id ? `${m.name} (you)` : m.name}
                  {m.role === "owner" && <span className="ml-2 text-ui-xs font-normal text-muted-foreground">owner</span>}
                </p>
                <p className={`text-ui-xs ${m.free ? "font-semibold text-green-600" : "text-muted-foreground"}`}>
                  {m.free ? `Up for a break${m.freeSince ? ` since ${clock(m.freeSince)}` : ""}` : "Busy"}
                </p>
              </div>
              {m.id !== me.id && m.phone ? (
                <span className="flex gap-1.5">
                  <a href={telLink(m.phone)} aria-label={`Call ${m.name}`} className="k-huddle cc-grad cc-tile flex size-9 items-center justify-center rounded-full">
                    <Phone className="size-4" />
                  </a>
                  <a href={whatsappLink(m.phone, "Chai break?")} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${m.name}`} className="flex size-9 items-center justify-center rounded-full bg-[#25d366] text-white transition active:scale-90">
                    <MessageCircle className="size-4" />
                  </a>
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle cls="k-huddle" icon={Smartphone} title="You and this phone" />
        <div className="cc-vcard divide-y divide-border">
          <Row title="Your name" description={nameNote || `Signed in as ${me.phone ?? me.email ?? "you"}.`}>
            <span className="flex gap-2">
              <input aria-label="Your name" className="cc-input !w-40" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
              <Button disabled={!name.trim() || name === me.name} onClick={() => void saveProfile({ name: name.trim() })}>
                Save
              </Button>
            </span>
          </Row>
          <Row title="Show my number to my crews" description="Lets crew mates call or WhatsApp you in one tap.">
            <Switch label="Show my number to my crews" checked={me.showPhone} onChange={(v) => void saveProfile({ showPhone: v })} />
          </Row>
          <AlertsRow config={config} />
          <InstallRow />
          {!pushSupported() && <Row title="Locked-phone alerts" description="This browser can't get them. Chrome on Android, or the Home Screen app on iPhone, can." />}
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-2">
        <Button variant="ghost" pending={leaving} onClick={leave}>
          <LogOut />
          Leave {crew.name}
        </Button>
        <Button variant="ghost" onClick={onSignOut}>
          Sign out
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </div>
  );
}

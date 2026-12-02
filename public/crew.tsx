import { useEffect, useState } from "react";
import { Button, Input, Switch, SettingsGroup, SettingsRow } from "@blob/ui";
import { Copy, Download, LogOut, MessageCircle, Phone, Share2, Smartphone, UsersRound } from "lucide-react";
import { clock, send, errorText, alertsOn, telLink, whatsappLink, type Crew, type Member } from "./shared.tsx";
import { Avatar, SectionTitle } from "./ui.tsx";

/** The browser's install prompt, kept from when it fired. */
type InstallPrompt = Event & { prompt: () => Promise<void> };
let installPrompt: InstallPrompt | null = null;
const installListeners = new Set<() => void>();
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event as InstallPrompt;
  installListeners.forEach((f) => f());
});

export function AlertsRow() {
  const supported = typeof Notification !== "undefined";
  const [on, setOn] = useState(alertsOn());
  const [note, setNote] = useState("");
  const change = async (want: boolean) => {
    setNote("");
    if (!want) {
      localStorage.setItem("alerts", "off");
      setOn(false);
      return;
    }
    localStorage.removeItem("alerts");
    const answer = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    setOn(answer === "granted");
    setNote(answer === "granted" ? "" : "Alerts are blocked in this browser's site settings.");
  };
  return (
    <SettingsRow
      title="Break alerts"
      description={
        supported
          ? note || "A ping when someone calls a break, and when one you joined is on."
          : "On iPhone, add the app to your Home Screen first, then turn alerts on there."
      }
    >
      <Switch aria-label="Break alerts" checked={on} disabled={!supported} onCheckedChange={change} />
    </SettingsRow>
  );
}

function InstallRow() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    installListeners.add(f);
    return () => void installListeners.delete(f);
  }, []);
  const installed = window.matchMedia("(display-mode: standalone)").matches;
  return (
    <SettingsRow
      title="Get the app"
      description={
        installed
          ? "Installed on this device."
          : installPrompt
            ? "Put Chai Break on your home screen like any other app."
            : "iPhone: in Safari, tap Share, then Add to Home Screen. Android: in Chrome, open the menu, then Install app."
      }
    >
      {!installed && installPrompt && (
        <Button
          size="sm"
          variant="secondary"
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
    </SettingsRow>
  );
}

export function CrewTab({
  crew,
  members,
  me,
  onLeft,
}: {
  crew: Crew;
  members: Member[];
  me: string;
  onLeft: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const mine = members.find((m) => m.user === me);
  const [phone, setPhone] = useState(mine?.phone ?? "");
  const [phoneNote, setPhoneNote] = useState("");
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
      // the person closed the share sheet
    }
  };
  const savePhone = async () => {
    setPhoneNote("");
    try {
      await send("POST", "/api/me/phone", { phone });
      setPhoneNote(phone ? "Saved. Your crew can now call or WhatsApp you." : "Number removed.");
    } catch (error) {
      setPhoneNote(errorText(error));
    }
  };
  const leave = async () => {
    setLeaving(true);
    setError("");
    try {
      await send("POST", `/api/crews/${crew.id}/leave`);
      onLeft();
    } catch (error) {
      setError(errorText(error));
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
          <a href={`https://wa.me/?text=${encodeURIComponent(invite)}`} target="_blank" className="flex items-center gap-1.5 rounded-full bg-white/20 px-4 py-2 text-sm font-bold transition active:scale-95">
            <MessageCircle className="size-4" />
            WhatsApp
          </a>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle cls="k-crew" icon={UsersRound} title={`Crew, ${free.length} of ${members.length} free`} />
        <div className="cc-vcard divide-y divide-border">
          {members.map((m) => (
            <div key={m.user} className="flex items-center gap-3 px-4 py-3">
              <span className="relative">
                <Avatar name={m.name} size={40} />
                {m.free && <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-[var(--card)] bg-green-500" />}
              </span>
              <div className="min-w-0 flex-auto">
                <p className="truncate font-semibold">{m.user === me ? `${m.name} (you)` : m.name}</p>
                <p className={`text-ui-xs ${m.free ? "font-semibold text-green-600" : "text-muted-foreground"}`}>
                  {m.free ? `Up for a break${m.freeSince ? ` since ${clock(m.freeSince)}` : ""}` : "Busy"}
                </p>
              </div>
              {m.user !== me && m.phone ? (
                <span className="flex gap-1.5">
                  <a href={telLink(m.phone)} aria-label={`Call ${m.name}`} className="k-huddle cc-grad cc-tile flex size-9 items-center justify-center rounded-full">
                    <Phone className="size-4" />
                  </a>
                  <a href={whatsappLink(m.phone, "Chai break? ☕")} target="_blank" aria-label={`WhatsApp ${m.name}`} className="flex size-9 items-center justify-center rounded-full bg-[#25d366] text-white transition active:scale-90">
                    <MessageCircle className="size-4" />
                  </a>
                </span>
              ) : m.user !== me ? (
                <span className="text-ui-xs text-muted-foreground">No number</span>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle cls="k-huddle" icon={Smartphone} title="You and this phone" />
        <SettingsGroup>
          <SettingsRow title="Your phone number" description={phoneNote || "Lets your crew call or WhatsApp you in one tap."}>
            <span className="flex gap-2">
              <Input aria-label="Your phone number" className="w-40" type="tel" value={phone} placeholder="98765 43210" onChange={(e) => setPhone(e.target.value)} />
              <Button size="sm" variant="secondary" onClick={savePhone}>
                Save
              </Button>
            </span>
          </SettingsRow>
          <AlertsRow />
          <InstallRow />
        </SettingsGroup>
      </section>

      <div className="flex flex-col items-start gap-2">
        <Button size="sm" variant="ghost" pending={leaving} onClick={leave}>
          <LogOut />
          Leave {crew.name}
        </Button>
        {error && <p role="alert" className="text-ui-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
}

import { useState, type FormEvent } from "react";
import { ArrowLeft, Phone } from "lucide-react";
import { api, errorText, setSession } from "./api";
import type { AppConfig, Session, User } from "./types";
import { ErrorText, Field } from "./ui";

type Step = "phone" | "code";

export function SignIn({ config }: { config: AppConfig | null }) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [normalized, setNormalized] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [needName, setNeedName] = useState(false);
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const requestCode = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ phone: string; devCode?: string }>("/auth/otp/request", { body: { phone }, auth: false });
      setNormalized(r.phone);
      setDevCode(r.devCode ?? "");
      setStep("code");
      setCode("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ user: User; session: Session }>("/auth/otp/verify", { body: { phone: normalized, code, ...(needName ? { name } : {}) }, auth: false });
      setSession(r.session);
    } catch (err) {
      if (err instanceof Error && "code" in err && (err as { code: string }).code === "name_required") {
        setNeedName(true);
        setError("");
      } else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 px-5 pt-6 pb-10">
      <header className="cc-hero cc-hero-art flex min-h-[260px] flex-col justify-end gap-2 p-6">
        <div className="relative z-10 flex items-center gap-3">
          <img src="/icon-192.png" alt="" className="cc-float size-14 rounded-2xl shadow-lg ring-2 ring-white/50" />
          <h1 className="cc-font-display text-3xl font-extrabold leading-none drop-shadow">Chai, Sutta & Chit Chat</h1>
        </div>
        <p className="relative z-10 text-sm font-semibold opacity-95 drop-shadow">Call a tea, smoke, or catch-up break with your crew.</p>
      </header>

      <section className="cc-vcard flex flex-col gap-4 p-5">
        {step === "phone" ? (
          <form onSubmit={requestCode} className="flex flex-col gap-4">
            <div>
              <h2 className="cc-font-display text-2xl font-bold">Sign in</h2>
              <p className="text-ui-sm text-muted-foreground">We'll text you a 6-digit code. New here? This signs you up.</p>
            </div>
            <Field label="Phone number">
              <input className="cc-input" type="tel" inputMode="tel" autoComplete="tel" autoFocus required placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <ErrorText>{error}</ErrorText>
            <button type="submit" disabled={busy || phone.trim().length < 6} className="k-chai cc-grad cc-tile flex items-center justify-center gap-2 px-4 py-3 text-base font-bold">
              <Phone className="size-4" />
              {busy ? "Sending…" : "Send code"}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="flex flex-col gap-4">
            <button type="button" onClick={() => setStep("phone")} className="flex items-center gap-1 self-start text-ui-sm text-muted-foreground">
              <ArrowLeft className="size-4" />
              Change number
            </button>
            <div>
              <h2 className="cc-font-display text-2xl font-bold">Enter the code</h2>
              <p className="text-ui-sm text-muted-foreground">Sent to {normalized}.</p>
            </div>
            {devCode && (
              <p className="k-chitchat cc-tint rounded-2xl px-3 py-2 text-ui-sm font-semibold">
                Test mode (no SMS service yet): your code is <span className="tracking-widest">{devCode}</span>
              </p>
            )}
            <Field label="6-digit code">
              <input
                className="cc-input text-center text-xl tracking-[0.5em]"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </Field>
            {needName && (
              <Field label="Your name, as your crew sees it">
                <input className="cc-input" autoFocus required maxLength={60} placeholder="Vijay" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
            )}
            <ErrorText>{error}</ErrorText>
            <button type="submit" disabled={busy || code.length < 6 || (needName && !name.trim())} className="k-chai cc-grad cc-tile px-4 py-3 text-base font-bold">
              {busy ? "Checking…" : needName ? "Join" : "Sign in"}
            </button>
            <button type="button" onClick={() => requestCode()} disabled={busy} className="text-ui-sm text-muted-foreground underline">
              Send the code again
            </button>
          </form>
        )}
      </section>
      {config && config.sms === "console" && step === "phone" && <p className="text-center text-ui-xs text-muted-foreground">Test mode: codes show on screen instead of by SMS.</p>}
    </main>
  );
}

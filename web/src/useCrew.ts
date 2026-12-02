import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { getSocket } from "./realtime";
import type { Break, CrewState, Message } from "./types";

const CREW_EVENTS = ["break:created", "break:updated", "member:updated", "crew:updated", "plan:created", "plan:updated", "message:created"];

/** A crew's home screen data, kept current by the backend's live events. */
export function useCrew(crewId: string | null) {
  const [state, setState] = useState<CrewState | null>(null);
  const [error, setError] = useState("");
  const [ring, setRing] = useState<Break | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!crewId) return;
    try {
      setState(await api<CrewState>(`/crews/${crewId}/state`));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load your crew.");
    }
  }, [crewId]);

  useEffect(() => {
    setState(null);
    setRing(null);
    void load();
    if (!crewId) return;
    const s = getSocket();
    const soon = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(load, 120);
    };
    const handlers = CREW_EVENTS.map((event) => {
      const fn = (data: { crewId?: string; breakId?: string; message?: Message }) => {
        if (event === "message:created") window.dispatchEvent(new CustomEvent("3c:message", { detail: data }));
        if (!data?.crewId || data.crewId === crewId || event.startsWith("member") || event.startsWith("message")) soon();
      };
      s.on(event, fn);
      return [event, fn] as const;
    });
    const onRing = (b: Break) => {
      if (b.crewId === crewId) setRing(b);
      soon();
    };
    const onConnect = () => {
      s.emit("crew:subscribe", { crewId });
      soon();
    };
    s.on("break:ring", onRing);
    s.on("ready", onConnect);
    if (s.connected) s.emit("crew:subscribe", { crewId });
    const onVisible = () => document.visibilityState === "visible" && soon();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      handlers.forEach(([e, fn]) => s.off(e, fn));
      s.off("break:ring", onRing);
      s.off("ready", onConnect);
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [crewId, load]);

  return { state, error, reload: load, ring, clearRing: () => setRing(null) };
}

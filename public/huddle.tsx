// A voice huddle for the crew: WebRTC audio between everyone in it, signalled through the app's room.
import { useEffect, useRef, useState } from "react";
import { Button } from "@blob/ui";
import { Headphones, Mic, MicOff, PhoneOff } from "lucide-react";
import { Avatar, SectionTitle } from "./ui.tsx";

type Peer = { id: string; user: string; name: string; inCall: boolean; muted: boolean; seen: number };
type Signal =
  | { t: "here"; id: string; user: string; name: string; inCall: boolean; muted: boolean }
  | { t: "bye"; id: string }
  | { t: "offer" | "answer"; from: string; to: string; sdp: string };

const ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
const myId = crypto.randomUUID().slice(0, 12);

/** Waits for ICE gathering (at most 2.5 s) so one offer or answer carries every candidate. */
async function gathered(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === "complete") return;
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 2500);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(t);
        resolve();
      }
    });
  });
}

export function Huddle({ crew, me, myName }: { crew: string; me: string; myName: string }) {
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [inCall, setInCall] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const ws = useRef<WebSocket | null>(null);
  const pcs = useRef(new Map<string, RTCPeerConnection>());
  const local = useRef<MediaStream | null>(null);
  const known = useRef(new Map<string, boolean>());
  const state = useRef({ inCall, muted });
  state.current = { inCall, muted };

  const signal = (msg: Signal) => {
    if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(msg));
  };
  const announce = () =>
    signal({ t: "here", id: myId, user: me, name: myName, inCall: state.current.inCall, muted: state.current.muted });

  const watchLevel = (id: string, stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (ctx.state === "closed") return;
        analyser.getByteFrequencyData(data);
        const level = data.reduce((a, b) => a + b, 0) / data.length;
        setSpeaking((s) => {
          const on = level > 18;
          if (on === s.has(id)) return s;
          const next = new Set(s);
          if (on) next.add(id);
          else next.delete(id);
          return next;
        });
        setTimeout(tick, 200);
      };
      tick();
      stream.getTracks()[0]?.addEventListener("ended", () => ctx.close());
    } catch {
      // levels are a nicety
    }
  };

  const connection = (peer: string) => {
    let pc = pcs.current.get(peer);
    if (pc) return pc;
    pc = new RTCPeerConnection({ iceServers: ICE });
    pcs.current.set(peer, pc);
    if (local.current) local.current.getTracks().forEach((t) => pc!.addTrack(t, local.current!));
    else pc.addTransceiver("audio", { direction: "recvonly" });
    pc.createDataChannel("hi");
    pc.ontrack = (e) => {
      const audio = document.createElement("audio");
      audio.autoplay = true;
      audio.dataset.peer = peer;
      audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
      document.body.appendChild(audio);
      watchLevel(peer, audio.srcObject as MediaStream);
    };
    pc.onconnectionstatechange = () => {
      if (["failed", "closed"].includes(pc!.connectionState)) drop(peer);
    };
    return pc;
  };
  const drop = (peer: string) => {
    pcs.current.get(peer)?.close();
    pcs.current.delete(peer);
    document.querySelectorAll(`audio[data-peer="${peer}"]`).forEach((a) => a.remove());
  };

  useEffect(() => {
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;
    const open = () => {
      const socket = new WebSocket(`${location.origin.replace(/^http/, "ws")}/_blob-cloud/rooms/huddle-${crew}`);
      ws.current = socket;
      socket.onopen = announce;
      socket.onclose = () => {
        if (!closed) retry = setTimeout(open, 2000);
      };
      socket.onmessage = async (event) => {
        const msg = JSON.parse(String(event.data)) as Signal;
        if (msg.t === "here") {
          const isNew = !known.current.has(msg.id) || (msg.inCall && !known.current.get(msg.id));
          known.current.set(msg.id, msg.inCall);
          setPeers((p) => ({ ...p, [msg.id]: { ...msg, seen: Date.now() } }));
          if (isNew) announce();
          if (!msg.inCall) drop(msg.id);
          if (state.current.inCall && msg.inCall && myId < msg.id && !pcs.current.has(msg.id)) {
            const pc = connection(msg.id);
            await pc.setLocalDescription(await pc.createOffer());
            await gathered(pc);
            signal({ t: "offer", from: myId, to: msg.id, sdp: pc.localDescription!.sdp });
          }
        } else if (msg.t === "bye") {
          drop(msg.id);
          known.current.delete(msg.id);
          setPeers((p) => {
            const { [msg.id]: _, ...rest } = p;
            return rest;
          });
        } else if (msg.to === myId && msg.t === "offer" && state.current.inCall) {
          const pc = connection(msg.from);
          await pc.setRemoteDescription({ type: "offer", sdp: msg.sdp });
          await pc.setLocalDescription(await pc.createAnswer());
          await gathered(pc);
          signal({ t: "answer", from: myId, to: msg.from, sdp: pc.localDescription!.sdp });
        } else if (msg.to === myId && msg.t === "answer") {
          await pcs.current.get(msg.from)?.setRemoteDescription({ type: "answer", sdp: msg.sdp });
        }
      };
    };
    open();
    const beat = setInterval(() => {
      announce();
      setPeers((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => Date.now() - v.seen < 12000)));
    }, 4000);
    const bye = () => signal({ t: "bye", id: myId });
    addEventListener("pagehide", bye);
    return () => {
      closed = true;
      bye();
      clearInterval(beat);
      clearTimeout(retry);
      removeEventListener("pagehide", bye);
      ws.current?.close();
      [...pcs.current.keys()].forEach(drop);
      local.current?.getTracks().forEach((t) => t.stop());
    };
  }, [crew]);

  const joinCall = async () => {
    setError("");
    try {
      local.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      watchLevel(myId, local.current);
    } catch {
      local.current = null;
      setError("No microphone allowed, so you joined to listen. Allow the mic in your browser to talk.");
    }
    state.current.inCall = true;
    setInCall(true);
    announce();
  };
  const leave = () => {
    state.current.inCall = false;
    setInCall(false);
    [...pcs.current.keys()].forEach(drop);
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    announce();
  };
  const toggleMute = () => {
    const next = !muted;
    local.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    state.current.muted = next;
    setMuted(next);
    announce();
  };

  const others = Object.values(peers).filter((p) => p.inCall);
  const inside = inCall ? [{ id: myId, name: `${myName} (you)`, muted, user: me }, ...others] : others;
  const talking = others.map((p) => p.name.split(" ")[0]);

  return (
    <section className="k-huddle cc-vcard cc-vcard-accent flex flex-col gap-3 p-4">
      <SectionTitle
        cls="k-huddle"
        icon={Headphones}
        title="Voice huddle"
        action={
          inCall ? (
            <span className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
                {muted ? <MicOff /> : <Mic />}
                {muted ? "Unmute" : "Mute"}
              </Button>
              <Button size="sm" variant="destructive" onClick={leave}>
                <PhoneOff />
                Leave
              </Button>
            </span>
          ) : (
            <button onClick={joinCall} className="k-huddle cc-grad cc-tile flex items-center gap-2 px-4 py-2 text-sm font-bold">
              <Headphones className="size-4" />
              {others.length ? "Join" : "Start huddle"}
            </button>
          )
        }
      />
      {inside.length ? (
        <div className="flex flex-wrap gap-4">
          {inside.map((p) => (
            <div key={p.id} className="flex w-16 flex-col items-center gap-1 text-center">
              <span className={`relative rounded-full transition ${speaking.has(p.id) && !p.muted ? "cc-speaking" : ""}`}>
                <Avatar name={p.name.replace(" (you)", "")} size={48} />
                {p.muted && (
                  <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-red-500 text-white">
                    <MicOff className="size-3" />
                  </span>
                )}
              </span>
              <span className="w-full truncate text-ui-xs">{p.name}</span>
            </div>
          ))}
        </div>
      ) : null}
      <p className="text-ui-sm text-muted-foreground">
        {inCall
          ? others.length
            ? "You're live. Everyone here can hear you."
            : "You're in. Waiting for someone to hop on."
          : talking.length
            ? `${talking.join(", ")} ${talking.length === 1 ? "is" : "are"} talking now. Hop in.`
            : "Talk to the crew right from the app, no phone numbers needed."}
      </p>
      {error && <p className="text-ui-sm text-amber-600">{error}</p>}
    </section>
  );
}

// The crew's voice huddle: WebRTC audio between phones, with the backend passing offers and answers along.
import { useEffect, useRef, useState } from "react";
import { Headphones, Mic, MicOff, PhoneOff } from "lucide-react";
import { getSocket } from "./realtime";
import { Avatar, Button, SectionTitle } from "./ui";

type Peer = { socketId: string; userId: string; name: string; muted: boolean };
type Signal = { type: "offer" | "answer"; sdp: string };
const ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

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

export function Huddle({ crewId, me }: { crewId: string; me: { id: string; name: string } }) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [inCall, setInCall] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const mySid = useRef("");
  const pcs = useRef(new Map<string, RTCPeerConnection>());
  const local = useRef<MediaStream | null>(null);
  const live = useRef({ inCall: false });

  const watchLevel = (id: string, stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (ctx.state === "closed") return;
        analyser.getByteFrequencyData(data);
        const on = data.reduce((a, b) => a + b, 0) / data.length > 18;
        setSpeaking((s) => {
          if (on === s.has(id)) return s;
          const next = new Set(s);
          if (on) next.add(id);
          else next.delete(id);
          return next;
        });
        setTimeout(tick, 200);
      };
      tick();
      stream.getTracks()[0]?.addEventListener("ended", () => void ctx.close());
    } catch {
      /* levels are a nicety */
    }
  };

  const drop = (sid: string) => {
    pcs.current.get(sid)?.close();
    pcs.current.delete(sid);
    document.querySelectorAll(`audio[data-peer="${sid}"]`).forEach((a) => a.remove());
  };

  const connection = (sid: string) => {
    let pc = pcs.current.get(sid);
    if (pc) return pc;
    pc = new RTCPeerConnection({ iceServers: ICE });
    pcs.current.set(sid, pc);
    if (local.current) local.current.getTracks().forEach((t) => pc!.addTrack(t, local.current!));
    else pc.addTransceiver("audio", { direction: "recvonly" });
    pc.ontrack = (e) => {
      const audio = document.createElement("audio");
      audio.autoplay = true;
      audio.dataset.peer = sid;
      audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
      document.body.appendChild(audio);
      watchLevel(sid, audio.srcObject as MediaStream);
    };
    pc.onconnectionstatechange = () => {
      if (["failed", "closed"].includes(pc!.connectionState)) drop(sid);
    };
    return pc;
  };

  useEffect(() => {
    const s = getSocket();
    const send = (to: string, data: Signal) => s.emit("huddle:signal", { crewId, to, data });
    const onState = async (msg: { crewId: string; peers: Peer[] }) => {
      if (msg.crewId !== crewId) return;
      setPeers(msg.peers);
      if (!live.current.inCall || !mySid.current) return;
      const present = new Set(msg.peers.map((p) => p.socketId));
      [...pcs.current.keys()].filter((sid) => !present.has(sid)).forEach(drop);
      // The peer with the smaller socket ID makes the offer, so each pair connects once.
      for (const p of msg.peers) {
        if (p.socketId === mySid.current || pcs.current.has(p.socketId) || mySid.current > p.socketId) continue;
        const pc = connection(p.socketId);
        await pc.setLocalDescription(await pc.createOffer());
        await gathered(pc);
        send(p.socketId, { type: "offer", sdp: pc.localDescription!.sdp });
      }
    };
    const onSignal = async (msg: { crewId: string; from: string; data: Signal }) => {
      if (msg.crewId !== crewId || !live.current.inCall) return;
      if (msg.data.type === "offer") {
        const pc = connection(msg.from);
        await pc.setRemoteDescription({ type: "offer", sdp: msg.data.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc);
        send(msg.from, { type: "answer", sdp: pc.localDescription!.sdp });
      } else await pcs.current.get(msg.from)?.setRemoteDescription({ type: "answer", sdp: msg.data.sdp });
    };
    s.on("huddle:state", onState);
    s.on("huddle:signal", onSignal);
    return () => {
      s.off("huddle:state", onState);
      s.off("huddle:signal", onSignal);
      if (live.current.inCall) s.emit("huddle:leave", { crewId });
      live.current.inCall = false;
      [...pcs.current.keys()].forEach(drop);
      local.current?.getTracks().forEach((t) => t.stop());
    };
  }, [crewId]);

  const join = async () => {
    setError("");
    try {
      local.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      watchLevel("me", local.current);
    } catch {
      local.current = null;
      setError("No microphone allowed, so you joined to listen. Allow the mic in your browser to talk.");
    }
    live.current.inCall = true;
    setInCall(true);
    const ack = await getSocket().emitWithAck("huddle:join", { crewId, muted: false });
    if (ack?.error) {
      setError(ack.error);
      live.current.inCall = false;
      setInCall(false);
      return;
    }
    mySid.current = ack.socketId;
  };
  const leave = () => {
    live.current.inCall = false;
    setInCall(false);
    getSocket().emit("huddle:leave", { crewId });
    [...pcs.current.keys()].forEach(drop);
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
  };
  const toggleMute = () => {
    const next = !muted;
    local.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
    getSocket().emit("huddle:mute", { crewId, muted: next });
  };

  const others = peers.filter((p) => p.socketId !== mySid.current || !inCall);
  const shown = inCall ? peers : others;
  const talking = others.map((p) => (p.userId === me.id ? "You (another device)" : p.name.split(" ")[0]));

  return (
    <section className="k-huddle cc-vcard cc-vcard-accent flex flex-col gap-3 p-4">
      <SectionTitle
        cls="k-huddle"
        icon={Headphones}
        title="Voice huddle"
        action={
          inCall ? (
            <span className="flex gap-2">
              <Button onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
                {muted ? <MicOff /> : <Mic />}
                {muted ? "Unmute" : "Mute"}
              </Button>
              <Button variant="danger" onClick={leave}>
                <PhoneOff />
                Leave
              </Button>
            </span>
          ) : (
            <button onClick={() => void join()} className="k-huddle cc-grad cc-tile flex items-center gap-2 px-4 py-2 text-sm font-bold">
              <Headphones className="size-4" />
              {others.length ? "Join" : "Start huddle"}
            </button>
          )
        }
      />
      {shown.length > 0 && (
        <div className="flex flex-wrap gap-4">
          {shown.map((p) => {
            const isMe = p.socketId === mySid.current;
            const lit = speaking.has(isMe ? "me" : p.socketId) && !p.muted;
            return (
              <div key={p.socketId} className="flex w-16 flex-col items-center gap-1 text-center">
                <span className={`relative rounded-full transition ${lit ? "cc-speaking" : ""}`}>
                  <Avatar name={p.name} size={48} />
                  {p.muted && (
                    <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-red-500 text-white">
                      <MicOff className="size-3" />
                    </span>
                  )}
                </span>
                <span className="w-full truncate text-ui-xs">{isMe ? "You" : p.name}</span>
              </div>
            );
          })}
        </div>
      )}
      <p className="text-ui-sm text-muted-foreground">
        {inCall
          ? peers.length > 1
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

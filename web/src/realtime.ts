// One Socket.IO connection to the backend, signed in with the access token, for live updates and the huddle.
import { io, type Socket } from "socket.io-client";
import { API_BASE, socketToken } from "./api";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (socket) return socket;
  socket = io(API_BASE || undefined, {
    path: "/socket.io",
    transports: ["websocket", "polling"],
    // Called on every (re)connect, so a renewed token is used after the old one lapses.
    auth: (cb) => void socketToken().then((token) => cb({ token })),
  });
  socket.on("connect_error", (err) => {
    if (err.message === "unauthorized") setTimeout(() => socket?.connect(), 1500);
  });
  return socket;
}

export function closeSocket() {
  socket?.disconnect();
  socket = null;
}

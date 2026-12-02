# Chai, Sutta & Chit Chat

A website and installable phone app for friends and office colleagues to call breaks together: **Chai** (tea), **Sutta** (smoke), or **Chit Chat** (a casual catch up).

The backend is [vijayananda1980/3C_backend](https://github.com/vijayananda1980/3C_backend).

## What's here

| Folder | What it is |
| --- | --- |
| `web/` | The app: React 19, TypeScript, Vite, Tailwind CSS 4. Talks to 3C_backend over its REST API and Socket.IO. |
| `blob-app/` | The first version, which runs inside [Blob](https://blob.new) with its own built-in server. Kept while the new one beds in. |

## Features

- **Phone sign-in**: a six-digit code by SMS; first-timers add their name.
- **Crews**: make one, share its invite code or link (`/?join=CODE`), join, leave, say "I'm free".
- **Call a break** in one tap or with details (when, where, how many it needs), and **ring everyone**: their app shows an incoming call, and with push set up, locked phones ring too.
- **Answer in or out**: a break turns "on" once enough people are in; each break has a chat with quick replies.
- **Voice huddle**: live voice inside the app (WebRTC, signalled through the backend).
- **Call and WhatsApp** crew mates who share their number.
- **Food** and **entertainment** nearby, and **crew outings** with ticket booking (BookMyShow, District, Paytm) and each person's share.
- Installs on iPhone and Android home screens; follows the phone's light or dark setting.

## Run it

Start 3C_backend first (see its README), then:

```bash
cd web
npm install
npm run dev          # http://localhost:5173, calls the backend at localhost:4000
```

Or build it and let the backend serve it at one address:

```bash
cd web && npm run build
# in 3C_backend/.env: WEB_DIST=/path/to/3C/web/dist, then restart the backend
```

To call a backend elsewhere, build with `VITE_API_URL=https://api.example.com`.

Tests: `cd web && npm test`. GitHub Actions type-checks, tests, and builds on every push.

## Layout

```
web/src/main.tsx       entry: sign-in or home, theme
web/src/api.ts         REST client: tokens, automatic renewal
web/src/realtime.ts    Socket.IO connection
web/src/useCrew.ts     a crew's data, kept live
web/src/SignIn.tsx     phone and code screens
web/src/Home.tsx       header, tabs, breaks
web/src/breaks.tsx     break cards and chat
web/src/huddle.tsx     voice huddle
web/src/ring.tsx       incoming break call
web/src/places.tsx     food and fun nearby
web/src/plans.tsx      outings and bookings
web/src/crew.tsx       crew, profile, alerts, install
web/src/push.ts        Firebase push for locked phones
web/public/            icons, illustrations, manifest, service workers
```

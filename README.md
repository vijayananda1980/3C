# Chai, Sutta & Chit Chat

A website and installable phone app for friends and office colleagues to call breaks together: **Chai** (tea), **Sutta** (smoke), or **Chit Chat** (a casual catch up).

## Features

- **Crews**: groups of friends who join with an invite code or link.
- **Call a break**: pick the kind, when, where, and how many people it needs. Everyone answers I'm in or Skip; it's on once enough say yes.
- **Ring everyone**: friends' apps ring like a phone call until they answer.
- **Voice huddle**: live voice chat inside the app (WebRTC).
- **Call and WhatsApp** buttons for friends who add their number.
- **Chat** on each break, with quick replies.
- **Food nearby**: restaurants, cafes, and street food near the crew (OpenStreetMap via Photon).
- **Entertainment nearby** and **crew outings**: plan a movie, bowling, or mall trip, say who's in, then book tickets on BookMyShow, District, or Paytm and record the booking.
- Installable on iPhone and Android home screens (web app manifest and service worker).

## How it's built

A [Blob](https://blob.new) app:

- `app.json`: the app's name and the tables it uses.
- `server.ts`, `state.ts`, `tables.ts`, `places.ts`: the server, a Cloudflare Workers fetch handler in TypeScript that keeps its data in Blob tables.
- `public/`: the pages, React in TSX (`app.tsx` and its modules), `theme.css`, the manifest, service worker, icons, and illustrations in `public/art/`.

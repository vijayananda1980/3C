// Chai, Sutta & Chit Chat: crews call breaks, ring each other, find food and fun nearby, and plan outings.
import type { App, Env } from "@blob/app";
import { KINDS, TABLES, json, str, num, minutesFromNow, type Kind } from "./tables.ts";
import { myCrewIds, join, readState, seedSample } from "./state.ts";
import { nearby, geocode, reverse } from "./places.ts";

function inviteCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => letters[b % letters.length]).join("");
}

const notMember = () => json({ error: "You're not in this crew." }, 403);

export default {
  async setup(env) {
    await Promise.all(TABLES.map((table) => env.BLOB.defineTable(table)));
    await seedSample(env);
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const me = request.headers.get("blob-user-id");
    const myName = request.headers.get("blob-user-name") ?? "Someone";
    const owner = request.headers.get("blob-app-owner");
    if (!me) return json({ error: "Sign in to take a break with your crew." }, 401);
    const body: Record<string, unknown> =
      request.method === "GET" ? {} : await request.json().catch(() => ({}));
    const inCrew = async (crew: string) => (await myCrewIds(env, me)).includes(crew);

    try {
      if (path === "/api/state" && request.method === "GET") {
        return json(await readState(env, me, myName, owner, url.searchParams.get("crew") ?? ""));
      }

      // Places
      if (path === "/api/places" && request.method === "GET") {
        const crew = url.searchParams.get("crew") ?? "";
        if (!(await inCrew(crew))) return notMember();
        const { rows } = await env.BLOB.query(`SELECT lat, lon FROM crews WHERE id::text = $1`, [crew]);
        const [lat, lon] = rows[0] ?? [];
        if (lat === null || lat === undefined) return json({ error: "Set where your crew is first." }, 400);
        const type = url.searchParams.get("type") === "fun" ? "fun" : "food";
        return json(await nearby(env, type, Number(lat), Number(lon), url.searchParams.get("fresh") === "1"));
      }
      if (path === "/api/geocode" && request.method === "GET") {
        const q = str(url.searchParams.get("q"), 120);
        if (q.length < 2) return json({ results: [] });
        return json({ results: await geocode(q) });
      }

      // Crews
      if (path === "/api/crews" && request.method === "POST") {
        const name = str(body.name, 60);
        if (!name) return json({ error: "Give your crew a name." }, 400);
        const code = inviteCode();
        const { ids } = await env.BLOB.createRecords("crews", { name, code, spot: str(body.spot, 80), owner_name: myName });
        await join(env, String(ids[0]), me, myName);
        return json({ id: String(ids[0]), code }, 201);
      }
      if (path === "/api/crews/join" && request.method === "POST") {
        const code = str(body.code, 12).toUpperCase();
        const { rows } = await env.BLOB.query(`SELECT id, name FROM crews WHERE upper(code) = $1 LIMIT 1`, [code]);
        if (!rows.length) return json({ error: "No crew has that code. Check it with whoever shared it." }, 404);
        await join(env, String(rows[0][0]), me, myName);
        return json({ id: String(rows[0][0]), name: String(rows[0][1]) });
      }
      if (path === "/api/me/phone" && request.method === "POST") {
        const phone = str(body.phone, 20).replace(/[^\d+\s-]/g, "");
        const { rows } = await env.BLOB.query(`SELECT id FROM members WHERE person = $1`, [me]);
        if (rows.length) await env.BLOB.updateRecords("members", rows.map(([id]) => ({ id: String(id), values: { phone } })));
        return json({ ok: true });
      }
      const crewMatch = path.match(/^\/api\/crews\/([^/]+)\/(free|leave|location)$/);
      if (crewMatch && request.method === "POST") {
        const crew = crewMatch[1];
        if (!(await inCrew(crew))) return notMember();
        if (crewMatch[2] === "location") {
          const lat = num(body.lat);
          const lon = num(body.lon);
          if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return json({ error: "That location didn't come through." }, 400);
          const area = str(body.area, 80) || (await reverse(lat, lon));
          await env.BLOB.updateRecord("crews", crew, { lat, lon, area });
          return json({ ok: true, area });
        }
        const values =
          crewMatch[2] === "leave"
            ? { gone: true, free: false }
            : { free: body.free === true, free_since: body.free === true ? new Date().toISOString() : null };
        await env.BLOB.upsertRecord("members", "key", { key: `${crew}:${me}`, crew, person: me, user_name: myName, ...values });
        return json({ ok: true });
      }

      // Breaks
      if (path === "/api/breaks" && request.method === "POST") {
        const crew = str(body.crew, 40);
        if (!(await inCrew(crew))) return notMember();
        const kind = KINDS.includes(body.kind as Kind) ? (body.kind as Kind) : null;
        if (!kind) return json({ error: "Pick chai, sutta, or chit chat." }, 400);
        const minutes = Math.min(Math.max(Number(body.minutes) || 0, 0), 240);
        const minPeople = Math.min(Math.max(Math.round(Number(body.minPeople) || 2), 2), 20);
        const { ids } = await env.BLOB.createRecords("breaks", {
          crew,
          kind,
          start_at: minutesFromNow(minutes),
          place: str(body.place, 80),
          note: str(body.note, 200),
          min_people: minPeople,
          host: me,
          host_name: myName,
          status: "open",
          ring: body.ring === true,
        });
        const id = String(ids[0]);
        await env.BLOB.createRecords("replies", { key: `${id}:${me}`, break_id: id, person: me, user_name: myName, answer: "in" });
        await env.BLOB.upsertRecord("members", "key", { key: `${crew}:${me}`, crew, person: me, user_name: myName, free: true, free_since: new Date().toISOString() });
        return json({ id }, 201);
      }
      const breakMatch = path.match(/^\/api\/breaks\/([^/]+)\/(answer|cancel|messages)$/);
      if (breakMatch && request.method === "POST") {
        const id = breakMatch[1];
        const { rows } = await env.BLOB.query(`SELECT crew, host FROM breaks WHERE id::text = $1`, [id]);
        if (!rows.length) return json({ error: "That break is gone." }, 404);
        const [crew, host] = rows[0].map(String);
        if (!(await inCrew(crew))) return notMember();
        if (breakMatch[2] === "cancel") {
          if (host !== me) return json({ error: "Only whoever called it can call it off." }, 403);
          await env.BLOB.updateRecord("breaks", id, { status: "cancelled" });
          return json({ ok: true });
        }
        if (breakMatch[2] === "messages") {
          const text = str(body.text, 300);
          if (!text) return json({ error: "Write something first." }, 400);
          await env.BLOB.createRecords("messages", { break_id: id, person: me, user_name: myName, text });
          return json({ ok: true }, 201);
        }
        const answer = body.answer === "out" ? "out" : "in";
        await env.BLOB.upsertRecord("replies", "key", { key: `${id}:${me}`, break_id: id, person: me, user_name: myName, answer });
        return json({ ok: true });
      }

      // Outings and tickets
      if (path === "/api/plans" && request.method === "POST") {
        const crew = str(body.crew, 40);
        if (!(await inCrew(crew))) return notMember();
        const hubName = str(body.hubName, 100);
        const start = Date.parse(String(body.startAt ?? ""));
        if (!hubName) return json({ error: "Pick a place for the outing." }, 400);
        if (!Number.isFinite(start) || start < Date.now() - 3600000) return json({ error: "Pick a time that hasn't passed." }, 400);
        const { ids } = await env.BLOB.createRecords("plans", {
          crew,
          hub_name: hubName,
          hub_kind: str(body.hubKind, 40),
          hub_address: str(body.hubAddress, 160),
          hub_lat: num(body.hubLat),
          hub_lon: num(body.hubLon),
          hub_website: str(body.hubWebsite, 300),
          start_at: new Date(start).toISOString(),
          tickets: Math.min(Math.max(Math.round(Number(body.tickets) || 2), 1), 50),
          note: str(body.note, 200),
          host: me,
          host_name: myName,
          status: "planning",
        });
        const id = String(ids[0]);
        await env.BLOB.createRecords("plan_replies", { key: `${id}:${me}`, plan_id: id, person: me, user_name: myName, answer: "in" });
        return json({ id }, 201);
      }
      const planMatch = path.match(/^\/api\/plans\/([^/]+)\/(answer|book|cancel)$/);
      if (planMatch && request.method === "POST") {
        const id = planMatch[1];
        const { rows } = await env.BLOB.query(`SELECT crew, host FROM plans WHERE id::text = $1`, [id]);
        if (!rows.length) return json({ error: "That outing is gone." }, 404);
        const [crew, host] = rows[0].map(String);
        if (!(await inCrew(crew))) return notMember();
        if (planMatch[2] === "cancel") {
          if (host !== me) return json({ error: "Only whoever planned it can cancel it." }, 403);
          await env.BLOB.updateRecord("plans", id, { status: "cancelled" });
          return json({ ok: true });
        }
        if (planMatch[2] === "book") {
          const price = num(body.priceEach);
          await env.BLOB.updateRecord("plans", id, {
            status: "booked",
            booking_ref: str(body.bookingRef, 60),
            price_each: price !== null && Number.isFinite(price) && price >= 0 ? price : null,
            booked_by_name: myName,
            ...(Number(body.tickets) > 0 ? { tickets: Math.min(Math.round(Number(body.tickets)), 50) } : {}),
          });
          return json({ ok: true });
        }
        const answer = body.answer === "out" ? "out" : "in";
        await env.BLOB.upsertRecord("plan_replies", "key", { key: `${id}:${me}`, plan_id: id, person: me, user_name: myName, answer });
        return json({ ok: true });
      }
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Something went wrong. Try again." }, 502);
    }
    return json({ error: "Not found" }, 404);
  },
} satisfies App;

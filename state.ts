import type { Env } from "@blob/app";
import { SAMPLE_FRIENDS, SAMPLE_PLACE, minutesFromNow, type Kind } from "./tables.ts";

export async function myCrewIds(env: Env, me: string): Promise<string[]> {
  const { rows } = await env.BLOB.query(
    `SELECT crew FROM members WHERE person = $1 AND coalesce(gone, false) = false`,
    [me],
  );
  return rows.map(([crew]) => String(crew));
}

export async function join(env: Env, crew: string, me: string, name: string) {
  const { rows } = await env.BLOB.query(
    `SELECT phone FROM members WHERE person = $1 AND coalesce(phone, '') <> '' LIMIT 1`,
    [me],
  );
  await env.BLOB.upsertRecord("members", "key", {
    key: `${crew}:${me}`,
    crew,
    person: me,
    user_name: name,
    gone: false,
    ...(rows.length ? { phone: String(rows[0][0]) } : {}),
  });
}

/** Run from setup: puts the sample crew on the map and gives it an outing to look at. */
export async function seedSample(env: Env) {
  const { rows } = await env.BLOB.query(`SELECT id, lat FROM crews WHERE code = 'CHAI01' LIMIT 1`);
  if (!rows.length) return;
  const crew = String(rows[0][0]);
  if (rows[0][1] === null) await env.BLOB.updateRecord("crews", crew, SAMPLE_PLACE);
  const plans = await env.BLOB.query(`SELECT count(*) FROM plans WHERE crew = $1`, [crew]);
  if (Number(plans.rows[0]?.[0] ?? 0) > 0) return;
  const friday = new Date();
  friday.setUTCDate(friday.getUTCDate() + 1);
  friday.setUTCHours(13, 30, 0, 0); // 7 PM in India
  const { ids } = await env.BLOB.createRecords("plans", {
    crew,
    hub_name: "AMB Cinemas",
    hub_kind: "Cinema",
    hub_address: "Sarath City Capital Mall, Kondapur",
    hub_lat: 17.4569,
    hub_lon: 78.3649,
    hub_website: "",
    start_at: friday.toISOString(),
    tickets: 5,
    note: "Evening show after work, dinner after?",
    host: "sample-arjun",
    host_name: "Arjun",
    status: "planning",
  });
  await env.BLOB.createRecords(
    "plan_replies",
    ["sample-arjun:Arjun", "sample-sneha:Sneha", "sample-ravi:Ravi"].map((p) => {
      const [person, name] = p.split(":");
      return { key: `${ids[0]}:${person}`, plan_id: ids[0], person, user_name: name, answer: "in" };
    }),
  );
}

/** The app's maker lands in the sample crew, with friends and a fresh break, so it opens alive. */
async function seedForOwner(env: Env, me: string, name: string) {
  const { rows } = await env.BLOB.query(`SELECT id FROM crews WHERE code = 'CHAI01' LIMIT 1`);
  if (!rows.length) return;
  const crew = String(rows[0][0]);
  await join(env, crew, me, name);
  for (const f of SAMPLE_FRIENDS) {
    await env.BLOB.upsertRecord("members", "key", {
      key: `${crew}:${f.id}`,
      crew,
      person: f.id,
      user_name: f.name,
      free: f.free,
      free_since: f.free ? minutesFromNow(-5) : null,
      gone: false,
    });
  }
  const { ids } = await env.BLOB.createRecords("breaks", {
    crew,
    kind: "chai",
    start_at: minutesFromNow(10),
    place: "Ramu's tea stall, Gate 2",
    note: "Cutting chai and samosa, who's coming?",
    min_people: 3,
    host: "sample-ravi",
    host_name: "Ravi",
    status: "open",
  });
  await env.BLOB.createRecords("replies", [
    { key: `${ids[0]}:sample-ravi`, break_id: ids[0], person: "sample-ravi", user_name: "Ravi", answer: "in" },
    { key: `${ids[0]}:sample-priya`, break_id: ids[0], person: "sample-priya", user_name: "Priya", answer: "in" },
  ]);
}

const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null);
type Row = unknown[];
const people = (rows: Row[], id: string, answer: string) =>
  rows.filter((r) => String(r[0]) === id && r[3] === answer).map((r) => ({ user: String(r[1]), name: String(r[2]) }));

export async function readState(env: Env, me: string, myName: string, owner: string | null, want: string) {
  let crewIds = await myCrewIds(env, me);
  if (!crewIds.length && me === owner) {
    const { rows } = await env.BLOB.query(`SELECT count(*) FROM members WHERE person = $1`, [me]);
    if (Number(rows[0]?.[0] ?? 0) === 0) {
      await seedForOwner(env, me, myName);
      crewIds = await myCrewIds(env, me);
    }
  }
  const crewsRes = crewIds.length
    ? await env.BLOB.query(
        `SELECT id, name, code, spot, lat, lon, area FROM crews WHERE id::text = ANY($1::text[]) ORDER BY created_at`,
        [`{${crewIds.join(",")}}`],
      )
    : { rows: [] as Row[] };
  const crews = crewsRes.rows.map(([id, name, code, spot, lat, lon, area]) => ({
    id: String(id),
    name: String(name),
    code: String(code),
    spot: String(spot ?? ""),
    lat: lat === null ? null : Number(lat),
    lon: lon === null ? null : Number(lon),
    area: String(area ?? ""),
  }));
  const crew = crews.find((c) => c.id === want)?.id ?? crews[0]?.id ?? null;
  const base = { me: { id: me, name: myName }, crews, crew };
  if (!crew) return { ...base, members: [], breaks: [], plans: [] };

  const since = new Date(Date.now() - 12 * 3600000).toISOString();
  const planSince = new Date(Date.now() - 6 * 3600000).toISOString();
  const [members, breaks, replies, messages, plans, planReplies] = await Promise.all([
    env.BLOB.query(
      `SELECT person, user_name, coalesce(free, false), free_since, coalesce(phone, '') FROM members
       WHERE crew = $1 AND coalesce(gone, false) = false ORDER BY user_name`,
      [crew],
    ),
    env.BLOB.query(
      `SELECT id, kind, start_at, place, note, min_people, host, host_name, status, created_at, coalesce(ring, false)
       FROM breaks WHERE crew = $1 AND start_at >= $2 ORDER BY start_at LIMIT 200`,
      [crew, since],
    ),
    env.BLOB.query(
      `SELECT break_id, person, user_name, answer FROM replies
       WHERE break_id IN (SELECT id::text FROM breaks WHERE crew = $1 AND start_at >= $2) ORDER BY updated_at`,
      [crew, since],
    ),
    env.BLOB.query(
      `SELECT break_id, person, user_name, text, created_at FROM messages
       WHERE break_id IN (SELECT id::text FROM breaks WHERE crew = $1 AND start_at >= $2)
       ORDER BY created_at LIMIT 500`,
      [crew, since],
    ),
    env.BLOB.query(
      `SELECT id, hub_name, hub_kind, hub_address, hub_lat, hub_lon, hub_website, start_at, tickets, note,
              host, host_name, status, coalesce(booking_ref, ''), price_each, coalesce(booked_by_name, '')
       FROM plans WHERE crew = $1 AND start_at >= $2 ORDER BY start_at LIMIT 100`,
      [crew, planSince],
    ),
    env.BLOB.query(
      `SELECT plan_id, person, user_name, answer FROM plan_replies
       WHERE plan_id IN (SELECT id::text FROM plans WHERE crew = $1 AND start_at >= $2) ORDER BY updated_at`,
      [crew, planSince],
    ),
  ]);
  return {
    ...base,
    members: members.rows.map(([user, name, free, freeSince, phone]) => ({
      user: String(user),
      name: String(name),
      free: free === true,
      freeSince: iso(freeSince),
      phone: String(phone),
    })),
    breaks: breaks.rows.map(([id, kind, startAt, place, note, min, host, hostName, status, created, ring]) => ({
      id: String(id),
      kind: String(kind) as Kind,
      startAt: iso(startAt)!,
      place: String(place ?? ""),
      note: String(note ?? ""),
      minPeople: Number(min ?? 2),
      host: String(host),
      hostName: String(hostName),
      status: String(status ?? "open"),
      createdAt: iso(created)!,
      ring: ring === true,
      going: people(replies.rows, String(id), "in"),
      skipping: people(replies.rows, String(id), "out"),
      messages: messages.rows
        .filter((m) => String(m[0]) === String(id))
        .map((m) => ({ user: String(m[1]), name: String(m[2]), text: String(m[3]), at: iso(m[4])! })),
    })),
    plans: plans.rows.map((p) => ({
      id: String(p[0]),
      hubName: String(p[1]),
      hubKind: String(p[2] ?? ""),
      hubAddress: String(p[3] ?? ""),
      hubLat: p[4] === null ? null : Number(p[4]),
      hubLon: p[5] === null ? null : Number(p[5]),
      hubWebsite: String(p[6] ?? ""),
      startAt: iso(p[7])!,
      tickets: Number(p[8] ?? 0),
      note: String(p[9] ?? ""),
      host: String(p[10]),
      hostName: String(p[11]),
      status: String(p[12] ?? "planning"),
      bookingRef: String(p[13]),
      priceEach: p[14] === null ? null : Number(p[14]),
      bookedByName: String(p[15]),
      going: people(planReplies.rows, String(p[0]), "in"),
      skipping: people(planReplies.rows, String(p[0]), "out"),
    })),
  };
}

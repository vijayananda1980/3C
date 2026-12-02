// Nearby food and fun, and place search, from OpenStreetMap through Photon (komoot), cached in place_cache.
import type { Env } from "@blob/app";

const UA = "ChaiSuttaChitChat/1.0 (Blob app)";
const PHOTON = "https://photon.komoot.io";
const DAY = 24 * 3600000;

export type Place = {
  id: string;
  name: string;
  kind: string;
  detail: string;
  address: string;
  lat: number;
  lon: number;
  distance: number;
  phone: string;
  website: string;
  hours: string;
};

/** Each group is one request, so one busy kind (malls) doesn't crowd out the rest. */
const FOOD_GROUPS = [
  { tags: ["amenity:restaurant"], radius: 2, limit: 30 },
  { tags: ["amenity:cafe", "amenity:ice_cream"], radius: 2, limit: 20 },
  { tags: ["amenity:fast_food", "amenity:food_court"], radius: 2, limit: 20 },
];
const FUN_GROUPS = [
  { tags: ["amenity:cinema"], radius: 8, limit: 15 },
  { tags: ["shop:mall"], radius: 8, limit: 10 },
  { tags: ["amenity:theatre", "amenity:arts_centre"], radius: 8, limit: 8 },
  {
    tags: ["leisure:bowling_alley", "leisure:amusement_arcade", "leisure:water_park", "tourism:theme_park", "leisure:escape_game", "leisure:trampoline_park"],
    radius: 20,
    limit: 12,
  },
  { tags: ["tourism:zoo", "tourism:museum", "tourism:aquarium"], radius: 15, limit: 8 },
];

const KIND_LABEL: Record<string, string> = {
  restaurant: "Restaurant",
  cafe: "Cafe",
  fast_food: "Fast food",
  food_court: "Food court",
  ice_cream: "Ice cream",
  cinema: "Cinema",
  theatre: "Theatre",
  arts_centre: "Arts centre",
  mall: "Mall",
  bowling_alley: "Bowling",
  amusement_arcade: "Gaming arcade",
  water_park: "Water park",
  theme_park: "Theme park",
  escape_game: "Escape room",
  trampoline_park: "Trampoline park",
  zoo: "Zoo",
  museum: "Museum",
  aquarium: "Aquarium",
};

function distance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = 6371000;
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(a)));
}

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined> & { osm_id?: string | number };
};

async function photon(path: string): Promise<Feature[]> {
  const res = await fetch(`${PHOTON}${path}`, {
    headers: { "user-agent": UA, "accept-language": "en" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`Map search answered ${res.status}. Try again in a minute.`);
  const data = (await res.json()) as { features?: Feature[] };
  return data.features ?? [];
}

const addressOf = (p: Feature["properties"]) =>
  [p.housenumber, p.street, p.locality ?? p.district, p.city].filter(Boolean).slice(0, 3).join(", ");

export async function nearby(env: Env, type: "food" | "fun", lat: number, lon: number, fresh = false) {
  const key = `${type}:${lat.toFixed(3)}:${lon.toFixed(3)}`;
  const cached = await env.BLOB.query(
    `SELECT data, date_part('epoch', fetched_at) * 1000 FROM place_cache WHERE key = $1 LIMIT 1`,
    [key],
  );
  const hit = cached.rows[0]
    ? { data: String(cached.rows[0][0]), fetchedAt: new Date(Number(cached.rows[0][1])).toISOString() }
    : null;
  if (hit && !fresh && Date.now() - Date.parse(hit.fetchedAt) < DAY) {
    return { places: JSON.parse(hit.data) as Place[], fetchedAt: hit.fetchedAt };
  }
  const groups = type === "food" ? FOOD_GROUPS : FUN_GROUPS;
  const results = await Promise.allSettled(
    groups.map((g) =>
      photon(
        `/reverse?lat=${lat}&lon=${lon}&radius=${g.radius}&limit=${g.limit}&${g.tags
          .map((t) => `osm_tag=${encodeURIComponent(t)}`)
          .join("&")}`,
      ),
    ),
  );
  if (results.every((r) => r.status === "rejected")) {
    if (hit) return { places: JSON.parse(hit.data) as Place[], fetchedAt: hit.fetchedAt, stale: true };
    throw (results[0] as PromiseRejectedResult).reason;
  }
  const seen = new Set<string>();
  const places: Place[] = [];
  for (const f of results.flatMap((r) => (r.status === "fulfilled" ? r.value : []))) {
    const p = f.properties;
    const [plon, plat] = f.geometry.coordinates;
    if (!p.name) continue;
    const dedupe = p.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    places.push({
      id: `${p.osm_type ?? ""}${p.osm_id ?? dedupe}`,
      name: p.name,
      kind: KIND_LABEL[p.osm_value ?? ""] ?? p.osm_value ?? "",
      detail: p.locality ?? p.district ?? "",
      address: addressOf(p),
      lat: plat,
      lon: plon,
      distance: distance(lat, lon, plat, plon),
      phone: "",
      website: "",
      hours: "",
    });
  }
  places.sort((a, b) => a.distance - b.distance);
  const top = places.slice(0, 70);
  const fetchedAt = new Date().toISOString();
  await env.BLOB.upsertRecord("place_cache", "key", { key, data: JSON.stringify(top), fetched_at: fetchedAt });
  return { places: top, fetchedAt };
}

export async function geocode(q: string) {
  const features = await photon(`/api/?q=${encodeURIComponent(q)}&limit=6`);
  return features.map((f) => {
    const p = f.properties;
    return {
      name: [p.name, p.city ?? p.district, p.state].filter(Boolean).join(", "),
      lat: f.geometry.coordinates[1],
      lon: f.geometry.coordinates[0],
    };
  });
}

export async function reverse(lat: number, lon: number) {
  try {
    const [f] = await photon(`/reverse?lat=${lat}&lon=${lon}&limit=1`);
    const p = f?.properties ?? {};
    return [p.locality ?? p.district ?? p.name, p.city ?? p.state].filter(Boolean).join(", ") || "Your location";
  } catch {
    return "Your location";
  }
}

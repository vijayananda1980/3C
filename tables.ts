import type { Env } from "@blob/app";

export const KINDS = ["chai", "chutta", "chitchat"] as const;
export type Kind = (typeof KINDS)[number];

export const TABLES = [
  {
    name: "crews",
    fields: [
      { name: "name", type: "text" },
      { name: "code", type: "text" }, // invite code friends type to join
      { name: "spot", type: "text" }, // the usual place
      { name: "owner_name", type: "text" },
      { name: "lat", type: "number" }, // where "nearby" is measured from
      { name: "lon", type: "number" },
      { name: "area", type: "text" },
    ],
    records: [
      { name: "Office Gang", code: "CHAI01", spot: "Ramu's tea stall, Gate 2", owner_name: "Sample" },
    ],
  },
  {
    name: "members",
    fields: [
      { name: "key", type: "text" }, // crew:person
      { name: "crew", type: "text" },
      { name: "person", type: "text" },
      { name: "user_name", type: "text" },
      { name: "free", type: "boolean" },
      { name: "free_since", type: "datetime" },
      { name: "gone", type: "boolean" },
      { name: "phone", type: "text" },
    ],
  },
  {
    name: "breaks",
    fields: [
      { name: "crew", type: "text" },
      { name: "kind", type: "option", options: [...KINDS] },
      { name: "start_at", type: "datetime" },
      { name: "place", type: "text" },
      { name: "note", type: "text" },
      { name: "min_people", type: "integer" },
      { name: "host", type: "text" },
      { name: "host_name", type: "text" },
      { name: "status", type: "option", options: ["open", "cancelled"] },
      { name: "ring", type: "boolean" }, // rings everyone's app like a phone call
    ],
  },
  {
    name: "replies",
    fields: [
      { name: "key", type: "text" }, // break:person
      { name: "break_id", type: "text" },
      { name: "person", type: "text" },
      { name: "user_name", type: "text" },
      { name: "answer", type: "option", options: ["in", "out"] },
    ],
  },
  {
    name: "messages",
    fields: [
      { name: "break_id", type: "text" },
      { name: "person", type: "text" },
      { name: "user_name", type: "text" },
      { name: "text", type: "text" },
    ],
  },
  {
    name: "plans",
    fields: [
      { name: "crew", type: "text" },
      { name: "hub_name", type: "text" },
      { name: "hub_kind", type: "text" },
      { name: "hub_address", type: "text" },
      { name: "hub_lat", type: "number" },
      { name: "hub_lon", type: "number" },
      { name: "hub_website", type: "text" },
      { name: "start_at", type: "datetime" },
      { name: "tickets", type: "integer" },
      { name: "note", type: "text" },
      { name: "host", type: "text" },
      { name: "host_name", type: "text" },
      { name: "status", type: "option", options: ["planning", "booked", "cancelled"] },
      { name: "booking_ref", type: "text" },
      { name: "price_each", type: "number" },
      { name: "booked_by_name", type: "text" },
    ],
  },
  {
    name: "plan_replies",
    fields: [
      { name: "key", type: "text" }, // plan:person
      { name: "plan_id", type: "text" },
      { name: "person", type: "text" },
      { name: "user_name", type: "text" },
      { name: "answer", type: "option", options: ["in", "out"] },
    ],
  },
  {
    name: "place_cache",
    fields: [
      { name: "key", type: "text" },
      { name: "data", type: "longtext" },
      { name: "fetched_at", type: "datetime" },
    ],
  },
] satisfies Parameters<Env["BLOB"]["defineTable"]>[0][];

/** The sample crew sits in HITEC City, Hyderabad, until someone sets its location. */
export const SAMPLE_PLACE = { lat: 17.4474, lon: 78.3762, area: "HITEC City, Hyderabad" };

export const SAMPLE_FRIENDS = [
  { id: "sample-ravi", name: "Ravi", free: true },
  { id: "sample-priya", name: "Priya", free: true },
  { id: "sample-arjun", name: "Arjun", free: false },
  { id: "sample-sneha", name: "Sneha", free: false },
];

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
export const minutesFromNow = (m: number) => new Date(Date.now() + m * 60000).toISOString();
export const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

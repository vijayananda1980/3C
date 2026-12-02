import { describe, expect, it } from "vitest";
import { names, phaseOf, whenText, whatsappLink, metres } from "./lib";

const now = Date.parse("2026-12-02T10:00:00Z");
const b = (startOffsetMin: number, going: number, status = "open") => ({
  status,
  startAt: new Date(now + startOffsetMin * 60_000).toISOString(),
  minPeople: 2,
  going: Array.from({ length: going }, (_, i) => ({ id: `u${i}`, name: `P${i}` })),
});

describe("break phases", () => {
  it("matches the server's rules", () => {
    expect(phaseOf(b(5, 1), now)).toBe("waiting");
    expect(phaseOf(b(5, 2), now)).toBe("on");
    expect(phaseOf(b(-5, 2), now)).toBe("now");
    expect(phaseOf(b(-25, 2), now)).toBe("done");
    expect(phaseOf(b(5, 3, "cancelled"), now)).toBe("off");
  });
  it("says when", () => {
    expect(whenText(b(10, 1), now)).toMatch(/in 10 min$/);
    expect(whenText(b(-3, 2), now)).toMatch(/started 3 min ago$/);
  });
});

describe("helpers", () => {
  it("lists names with You", () => {
    expect(names([{ id: "a", name: "Ravi" }, { id: "me", name: "Vijay" }, { id: "b", name: "Priya" }], "me")).toBe("Ravi, You and Priya");
  });
  it("builds WhatsApp links and distances", () => {
    expect(whatsappLink("+91 98765 43210", "Chai?")).toBe("https://wa.me/919876543210?text=Chai%3F");
    expect(metres(240)).toBe("240 m");
    expect(metres(1530)).toBe("1.5 km");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("API client", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends the access token and turns errors into readable messages", async () => {
    const { api, setSession } = await import("./api");
    setSession({ accessToken: "A1", refreshToken: "R1", expiresIn: "15m" });
    const fetchMock = vi.fn().mockResolvedValue(json(404, { error: { code: "not_found", message: "That break is gone." } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(api("/breaks/x")).rejects.toMatchObject({ status: 404, code: "not_found", message: "That break is gone." });
    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe("Bearer A1");
  });

  it("renews the session once on a 401 and retries", async () => {
    const { api, setSession, getSession } = await import("./api");
    setSession({ accessToken: "old", refreshToken: "R1", expiresIn: "15m" });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { error: { code: "unauthorized", message: "Sign in first." } }))
      .mockResolvedValueOnce(json(200, { accessToken: "new", refreshToken: "R2", expiresIn: "15m" }))
      .mockResolvedValueOnce(json(200, { id: "me" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(api("/me")).resolves.toEqual({ id: "me" });
    expect(fetchMock.mock.calls[1][0]).toBe("/v1/auth/refresh");
    expect(fetchMock.mock.calls[2][1].headers.authorization).toBe("Bearer new");
    expect(getSession()?.refreshToken).toBe("R2");
  });

  it("signs out when the session can't be renewed", async () => {
    const { api, setSession, getSession, onSessionChange } = await import("./api");
    setSession({ accessToken: "old", refreshToken: "R1", expiresIn: "15m" });
    const changes: boolean[] = [];
    onSessionChange((v) => changes.push(v));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {})));
    await expect(api("/me")).rejects.toMatchObject({ status: 401 });
    expect(getSession()).toBeNull();
    expect(changes).toEqual([false]);
  });

  it("says when the server can't be reached", async () => {
    const { api } = await import("./api");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(api("/config", { auth: false })).rejects.toMatchObject({ code: "offline" });
  });
});

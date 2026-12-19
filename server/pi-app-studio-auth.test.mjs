import { describe, expect, it, vi } from "vitest";
import { APP_STUDIO_LOGIN_URL, exchangePiAccessToken, verifiedIdentity } from "./pi-app-studio-auth.mjs";

describe("Pi App Studio authentication", () => {
  it("sends only the Pi access token to the exact App Studio login endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ sessionToken: "app-studio-session-token-123", user: { uid: "verified-uid", username: "verified-user" } })
    });
    const result = await exchangePiAccessToken("x".repeat(32), fetchMock);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe(APP_STUDIO_LOGIN_URL);
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ accessToken: "x".repeat(32) });
    expect(result.user).toEqual({ uid: "verified-uid", username: "verified-user" });
  });

  it("uses only the identity returned by App Studio, never browser-supplied identity", () => {
    const requestBody = { accessToken: "x".repeat(32), uid: "attacker-uid", username: "attacker-name" };
    const verified = { sessionToken: "verified-session-token-123", user: { uid: "trusted-uid", username: "trusted-name" } };
    expect(verifiedIdentity(verified)).toEqual({ uid: "trusted-uid", username: "trusted-name" });
    expect(verifiedIdentity(requestBody)).toBeNull();
  });

  it("rejects invalid tokens and invalid App Studio responses", async () => {
    await expect(exchangePiAccessToken("short", vi.fn())).rejects.toMatchObject({ status: 400 });
    await expect(exchangePiAccessToken("x".repeat(32), vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ sessionToken: "token", user: { uid: "fake", username: "fake" } })
    }))).rejects.toMatchObject({ status: 502 });
  });

  it("maps invalid App Studio credentials to unauthorized", async () => {
    await expect(exchangePiAccessToken("x".repeat(32), vi.fn().mockResolvedValue({ ok: false, status: 401 })))
      .rejects.toMatchObject({ status: 401 });
  });
});

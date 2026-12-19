import { describe, expect, it, vi } from "vitest";
import { verifyPiSignInToken } from "./pi-native-signin-auth.mjs";

describe("Pi native Sign-In token verification", () => {
  it("verifies the bearer token with Pi and returns only its verified identity", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ uid: "pi-user-123", username: "pioneer" })
    });
    const identity = await verifyPiSignInToken("access-token-".repeat(4), fetchMock);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.minepi.com/v2/me");
    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe("Bearer " + "access-token-".repeat(4));
    expect(identity).toEqual({ uid: "pi-user-123", username: "pioneer" });
  });

  it("rejects missing or invalid Pi tokens", async () => {
    await expect(verifyPiSignInToken("short", vi.fn())).rejects.toMatchObject({ status: 400 });
    await expect(verifyPiSignInToken("access-token-".repeat(4), vi.fn().mockResolvedValue({
      ok: false, status: 401
    }))).rejects.toMatchObject({ status: 401 });
  });

  it("rejects incomplete identity responses", async () => {
    await expect(verifyPiSignInToken("access-token-".repeat(4), vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ uid: "pi-user-123" })
    }))).rejects.toMatchObject({ status: 502 });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../server/src/index";

const APP_STUDIO_LOGIN = "https://backend.appstudio-u7cm9zhmha0ruwv8.piappengine.com/pi/auth/v1/login";
const APP_ORIGIN = "https://pi-chess-production.up.railway.app";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Pi App Studio authentication", () => {
  it("uses App Studio's identity and ignores browser-supplied uid and username", async () => {
    const trustedUser = { uid: "appstudio-user-123", username: "verified_pioneer" };
    const appStudioFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      sessionToken: "app-studio-session-token",
      user: trustedUser
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    }));
    vi.stubGlobal("fetch", appStudioFetch);

    const request = new Request("https://api.example.com/api/auth/pi", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: APP_ORIGIN
      },
      body: JSON.stringify({
        accessToken: "pi-sdk-access-token",
        uid: "attacker-controlled-uid",
        username: "attacker-controlled-name"
      })
    });
    const env = {
      ALLOWED_ORIGIN: APP_ORIGIN,
      SESSION_SECRET: "test-session-secret-that-is-long-enough-32"
    };

    const response = await worker.fetch(request, env as never);
    const payload = await response.json() as {
      user?: { uid: string; username: string };
      sessionToken?: string;
    };

    expect(response.status).toBe(200);
    expect(payload.user).toEqual(trustedUser);
    expect(payload.sessionToken).toBeTruthy();
    expect(appStudioFetch).toHaveBeenCalledTimes(1);
    expect(appStudioFetch).toHaveBeenCalledWith(APP_STUDIO_LOGIN, expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ "Content-Type": "application/json" }),
      body: JSON.stringify({ accessToken: "pi-sdk-access-token" })
    }));
    expect(String(appStudioFetch.mock.calls[0][0])).not.toContain("api.minepi.com");
  });
});

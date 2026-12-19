export async function verifyPiSignInToken(accessToken, fetchImpl = fetch) {
  if (typeof accessToken !== "string" || accessToken.trim().length < 20 || accessToken.length > 4096) {
    const error = new Error("Pi access token required");
    error.status = 400;
    throw error;
  }
  let response;
  try {
    response = await fetchImpl("https://api.minepi.com/v2/me", {
      method: "GET",
      headers: { authorization: "Bearer " + accessToken, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000)
    });
  } catch {
    const error = new Error("Pi identity service unavailable");
    error.status = 502;
    throw error;
  }
  if (response.status === 401 || response.status === 403) {
    const error = new Error("Invalid Pi access token");
    error.status = 401;
    throw error;
  }
  if (!response.ok) {
    const error = new Error("Pi identity verification failed");
    error.status = 502;
    throw error;
  }
  let user;
  try { user = await response.json(); } catch {
    const error = new Error("Invalid Pi identity response");
    error.status = 502;
    throw error;
  }
  if (!user || typeof user.uid !== "string" || typeof user.username !== "string" ||
      !user.uid.trim() || !user.username.trim() || user.uid.length > 256 || user.username.length > 64) {
    const error = new Error("Pi returned an incomplete identity");
    error.status = 502;
    throw error;
  }
  return { uid: user.uid.trim(), username: user.username.trim() };
}

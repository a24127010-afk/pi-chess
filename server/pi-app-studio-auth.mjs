export const APP_STUDIO_LOGIN_URL = "https://backend.appstudio-u7cm9zhmha0ruwv8.piappengine.com/pi/auth/v1/login";

export function verifiedIdentity(response) {
  const user = response?.user;
  if (typeof response?.sessionToken !== "string" || response.sessionToken.trim().length < 16 ||
      !user || typeof user.uid !== "string" || typeof user.username !== "string" ||
      !user.uid.trim() || !user.username.trim() || user.uid.length > 256 || user.username.length > 64) return null;
  return { uid: user.uid.trim(), username: user.username.trim() };
}

export async function exchangePiAccessToken(accessToken, fetchImpl = fetch) {
  if (typeof accessToken !== "string" || accessToken.trim().length < 20 || accessToken.length > 4096) {
    const error = new Error("Pi access token required");
    error.status = 400;
    throw error;
  }
  let response;
  try {
    response = await fetchImpl(APP_STUDIO_LOGIN_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ accessToken }),
      signal: AbortSignal.timeout(12000)
    });
  } catch {
    const error = new Error("تعذر الوصول إلى خدمة التحقق من Pi App Studio.");
    error.status = 502;
    throw error;
  }
  if ([400, 401, 403].includes(response.status)) {
    const error = new Error("رفض App Studio رمز Pi.");
    error.status = 401;
    throw error;
  }
  if (!response.ok) {
    const error = new Error("App Studio verification failed");
    error.status = 502;
    throw error;
  }
  let data;
  try { data = await response.json(); } catch {
    const error = new Error("Invalid App Studio response");
    error.status = 502;
    throw error;
  }
  if (!verifiedIdentity(data)) {
    const error = new Error("App Studio did not return a verified user identity");
    error.status = 502;
    throw error;
  }
  return data;
}

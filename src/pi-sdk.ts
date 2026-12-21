export interface PiUser { uid: string; username: string }
export interface PiAuthResult { accessToken: string; user: PiUser }
export interface PiSdkApi {
  init(options: { version: "2.0" }): void | Promise<void>;
  signIn(options: { clientId: string; redirectUri: string; scopes?: string[]; state?: string }): void;
  authenticate(scopes: string[], onIncompletePaymentFound: (payment: unknown) => void): Promise<PiAuthResult>;
  createPayment(paymentData: { amount: number; memo: string; metadata: Record<string, string> }, callbacks: {
    onReadyForServerApproval(paymentId: string): void | Promise<void>;
    onReadyForServerCompletion(paymentId: string, txid: string): void | Promise<void>;
    onCancel(paymentId: string): void;
    onError(error: Error, payment?: unknown): void;
  }): void;
}
declare global { interface Window { Pi?: PiSdkApi } }

let initialization: Promise<void> | null = null;

function withTimeout<T>(promise: Promise<T>, milliseconds: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), milliseconds);
    promise.then(
      (value) => { window.clearTimeout(timer); resolve(value); },
      (error: unknown) => { window.clearTimeout(timer); reject(error); }
    );
  });
}

export function initializePiSdk(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("يتطلب تسجيل الدخول متصفح Pi."));
  if (!window.Pi) return Promise.reject(new Error("تعذر تحميل Pi SDK. أغلق Pi Browser وافتح التطبيق مجدداً مع اتصال إنترنت."));
  if (!initialization) {
    initialization = withTimeout(
      Promise.resolve(window.Pi.init({ version: "2.0" })).then(() => undefined),
      15000,
      "استغرق تهيئة Pi SDK وقتاً طويلاً. أعد فتح التطبيق داخل Pi Browser."
    ).catch((error) => {
      initialization = null;
      throw error;
    });
  }
  return initialization;
}

export async function authenticateWithPi(): Promise<PiAuthResult> {
  await initializePiSdk();
  const pi = window.Pi;
  if (!pi) throw new Error("فُقد اتصال Pi SDK. أعد تحميل التطبيق داخل Pi Browser.");
  const result = await withTimeout(
    pi.authenticate(["username"], () => {
      // Payments are not requested during sign-in in this release.
    }),
    120000,
    "لم تكتمل موافقة Pi خلال دقيقتين. تأكد من ظهور نافذة Pi ووافق عليها ثم أعد المحاولة."
  );
  if (!result || typeof result.accessToken !== "string" || result.accessToken.trim().length < 20) {
    throw new Error("لم يُرجع Pi رمز وصول صالحاً. أعد فتح التطبيق داخل Pi Browser.");
  }
  return result;
}


const PI_OAUTH_STATE_KEY = "pi-chess-oauth-state-v1";
export const PI_OAUTH_CLIENT_ID = import.meta.env.VITE_PI_OAUTH_CLIENT_ID || "";
export const PI_OAUTH_REDIRECT_URI = (import.meta.env.VITE_PI_OAUTH_REDIRECT_URI || "https://pichess-world.up.railway.app/signin/callback").trim();

export async function beginPiSignIn(): Promise<void> {
  await initializePiSdk();
  if (!PI_OAUTH_CLIENT_ID) throw new Error("معرّف Pi Sign-In غير مضبوط في إعدادات التطبيق.");
  const pi = window.Pi;
  if (!pi?.signIn) throw new Error("إصدار Pi SDK الحالي لا يدعم Pi.signIn. حدّث Pi Browser ثم أعد المحاولة.");
  const stateBytes = new Uint8Array(24);
  crypto.getRandomValues(stateBytes);
  const state = Array.from(stateBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  sessionStorage.setItem(PI_OAUTH_STATE_KEY, state);
  pi.signIn({ clientId: PI_OAUTH_CLIENT_ID, redirectUri: PI_OAUTH_REDIRECT_URI, scopes: ["username"], state });
}

export function consumePiSignInCallback(): string | null {
  if (typeof window === "undefined" || window.location.pathname !== "/signin/callback") return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const returnedState = params.get("state");
  const expectedState = sessionStorage.getItem(PI_OAUTH_STATE_KEY);
  sessionStorage.removeItem(PI_OAUTH_STATE_KEY);
  const accessToken = params.get("access_token");
  const error = params.get("error");
  window.history.replaceState({}, document.title, "/" + window.location.search);
  if (!expectedState || !returnedState || returnedState !== expectedState) {
    throw new Error("فشل التحقق الأمني من استجابة Pi Sign-In (state mismatch). أعد تسجيل الدخول.");
  }
  if (error) throw new Error(error === "access_denied" ? "رفضت طلب تسجيل الدخول من Pi." : "لم يكتمل تسجيل الدخول عبر Pi: " + error);
  if (!accessToken || params.get("token_type")?.toLowerCase() !== "bearer") {
    throw new Error("لم يُرجع Pi رمز وصول صالحاً. أعد المحاولة من Pi Browser.");
  }
  return accessToken;
}

export interface PiUser { uid: string; username: string }
export interface PiAuthResult { accessToken: string; user: PiUser }
export interface PiSdkApi {
  init(options: { version: "2.0"; sandbox?: boolean }): void | Promise<void>;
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
      Promise.resolve(window.Pi.init({ version: "2.0", sandbox: false })).then(() => undefined),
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

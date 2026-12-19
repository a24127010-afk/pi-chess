export interface PiUser { uid: string; username: string }
export interface PiAuthResult { accessToken: string; user: PiUser }
export interface PiSdkApi {
  init(options: { version: "2.0" }): void | Promise<void>;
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

export async function authenticateWithPi(): Promise<PiAuthResult> {
  if (typeof window === "undefined" || !window.Pi) {
    throw new Error("افتح التطبيق داخل Pi Browser لتسجيل الدخول.");
  }
  if (!initialization) {
    initialization = Promise.resolve(window.Pi.init({ version: "2.0" })).then(() => undefined);
  }
  await initialization;
  return window.Pi.authenticate(["username", "payments"], () => {
    // Payments are intentionally disabled in this release.
  });
}

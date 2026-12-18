export interface PiUser { uid: string; username: string }
export interface PiAuthResult { accessToken: string; user: PiUser }
export interface PiSdkApi {
  init(options: { version: "2.0"; sandbox: boolean }): void;
  authenticate(scopes: string[], onIncompletePaymentFound: (payment: unknown) => void): Promise<PiAuthResult>;
}
declare global { interface Window { Pi?: PiSdkApi } }

let initialized = false;
export async function authenticateWithPi(): Promise<PiAuthResult> {
  if (typeof window === "undefined" || !window.Pi) {
    throw new Error("افتح التطبيق داخل Pi Browser لتسجيل الدخول.");
  }
  if (!initialized) {
    window.Pi.init({ version: "2.0", sandbox: import.meta.env.DEV || import.meta.env.VITE_PI_SANDBOX === "true" });
    initialized = true;
  }
  return window.Pi.authenticate(["username"], () => {
    // Payments are intentionally disabled in this release.
  });
}

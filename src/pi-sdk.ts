export interface PiUser {
  uid: string;
  username: string;
}

export interface PiAuthResult {
  accessToken: string;
  user: PiUser;
}

export interface PiSdkApi {
  authenticate(
    scopes: string[],
    onIncompletePaymentFound: (payment: unknown) => void
  ): Promise<PiAuthResult>;
}

declare global {
  interface Window {
    Pi?: PiSdkApi;
  }
}

/**
 * Optional Pi Browser authentication adapter.
 * The returned access token must be verified by your backend before it is
 * trusted for authorization. Never treat a client-provided username or UID
 * as proof of identity.
 */
export async function authenticateWithPi(): Promise<PiAuthResult> {
  if (typeof window === "undefined" || !window.Pi) {
    throw new Error("Pi SDK غير متاح. افتح التطبيق داخل Pi Browser.");
  }
  return window.Pi.authenticate(["username"], () => {
    // Pi Chess v1 does not create or process payments.
  });
}

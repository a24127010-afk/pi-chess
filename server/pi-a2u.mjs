import PiNetwork from "pi-backend";

/**
 * Creates the official Pi backend client for App-to-User payouts.
 * The app wallet seed and Server API Key must exist only in the API service environment.
 */
export function createTestnetPiClient(env = process.env) {
  if (env.PI_A2U_NETWORK !== "testnet") {
    throw new Error("A2U payouts are disabled unless PI_A2U_NETWORK=testnet.");
  }
  const apiKey = env.PI_API_KEY;
  const walletSecret = env.PI_APP_WALLET_SECRET;
  if (!apiKey || apiKey.length < 20) throw new Error("PI_API_KEY is not configured.");
  if (!walletSecret || !/^S[A-Z2-7]{55}$/.test(walletSecret)) {
    throw new Error("PI_APP_WALLET_SECRET is missing or has an invalid format.");
  }
  return new PiNetwork(apiKey, walletSecret);
}

export const TESTNET_A2U_AMOUNT = 0.01;
export const TESTNET_A2U_MEMO = "PICHESS Testnet wallet verification";

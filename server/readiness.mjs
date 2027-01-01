export function isApiReady({ databaseConnected, schemaReady, sessionSecret }) {
  return databaseConnected === true &&
    schemaReady === true &&
    typeof sessionSecret === "string" &&
    sessionSecret.length >= 32;
}

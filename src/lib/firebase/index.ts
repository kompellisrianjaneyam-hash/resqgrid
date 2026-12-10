export {
  OPTIONAL_CLIENT_ENV_VARS,
  REQUIRED_CLIENT_ENV_VARS,
  REQUIRED_SERVER_ENV_VARS,
  getFirebaseClientConfig,
  getMissingClientEnvVars,
} from "./config";
export type { FirebaseClientConfig } from "./config";

export {
  getFirebaseClientApp,
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
  signInCoordinator,
  signOutCoordinator,
} from "./client";

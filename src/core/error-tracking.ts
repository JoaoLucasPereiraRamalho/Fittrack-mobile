import { initErrorTracking, wrapRoot } from "@/lib/error-tracking";
import { appEnv } from "./env";

export function startErrorTracking(): void {
  initErrorTracking({
    dsn: appEnv.sentryDsn,
    environment: appEnv.sentryEnvironment ?? (__DEV__ ? "development" : "production"),
  });
}

export { wrapRoot };

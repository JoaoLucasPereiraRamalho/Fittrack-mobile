import { useContext } from "react";
import { appEnv } from "./env";
import { SessionContext } from "./providers";

export function useCanAccessApp(): boolean {
  const status = useContext(SessionContext);
  return appEnv.devBypassAuth || status === "authenticated";
}

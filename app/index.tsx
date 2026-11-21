import { Redirect } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";

export default function Index() {
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo sua sessão" />;
  return <Redirect href={gate === "allowed" ? "/inicio" : "/login"} />;
}

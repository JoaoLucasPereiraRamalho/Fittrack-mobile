import { Redirect } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { NewVideoScreen } from "@/features/videos";

export default function NewVideoRoute() {
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <NewVideoScreen />;
}

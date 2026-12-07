import { Redirect, useLocalSearchParams } from "expo-router";
import { LoadingState } from "@/components/states";
import { useAccessGate } from "@/core/session";
import { VideoDetailScreen } from "@/features/videos";

export default function VideoDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const gate = useAccessGate();
  if (gate === "loading") return <LoadingState message="Abrindo o vídeo" />;
  if (gate === "denied") return <Redirect href="/login" />;
  return <VideoDetailScreen videoId={id} />;
}

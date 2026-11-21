import { useLocalSearchParams } from "expo-router";
import { InviteByCode } from "@/features/linking";

export default function InviteCodeRoute() {
  const { codigo } = useLocalSearchParams<{ codigo?: string }>();
  return <InviteByCode initialCode={codigo} />;
}

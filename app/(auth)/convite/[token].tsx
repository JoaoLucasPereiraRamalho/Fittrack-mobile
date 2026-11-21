import { useLocalSearchParams } from "expo-router";
import { InviteByLink } from "@/features/linking";

export default function InviteLinkRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <InviteByLink token={token} />;
}

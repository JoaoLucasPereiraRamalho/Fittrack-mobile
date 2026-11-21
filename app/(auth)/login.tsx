import { useLocalSearchParams } from "expo-router";
import { LoginForm } from "@/features/auth";

export default function LoginRoute() {
  const { convite } = useLocalSearchParams<{ convite?: string }>();
  return <LoginForm inviteToken={convite} />;
}

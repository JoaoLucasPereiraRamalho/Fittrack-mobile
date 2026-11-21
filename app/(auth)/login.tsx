import { useLocalSearchParams } from "expo-router";
import { LoginForm } from "@/features/auth";

export default function LoginRoute() {
  const { convite, codigo } = useLocalSearchParams<{
    convite?: string;
    codigo?: string;
  }>();
  return <LoginForm inviteCode={codigo} inviteToken={convite} />;
}

import { useLocalSearchParams } from "expo-router";
import { RegisterForm } from "@/features/auth";

export default function RegisterRoute() {
  const { convite, codigo } = useLocalSearchParams<{
    convite?: string;
    codigo?: string;
  }>();
  return <RegisterForm inviteCode={codigo} inviteToken={convite} />;
}

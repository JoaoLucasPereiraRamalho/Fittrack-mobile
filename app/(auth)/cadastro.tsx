import { useLocalSearchParams } from "expo-router";
import { RegisterForm } from "@/features/auth";

export default function RegisterRoute() {
  const { convite } = useLocalSearchParams<{ convite?: string }>();
  return <RegisterForm inviteToken={convite} />;
}

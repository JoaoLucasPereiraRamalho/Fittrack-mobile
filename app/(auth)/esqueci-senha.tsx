import { EmptyState } from "@/components/states";
import { Screen, Text } from "@/components/ui";

export default function ForgotPasswordScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Esqueci minha senha</Text>
      <EmptyState
        description="A recuperação de senha estará disponível em breve."
        title="Em construção"
      />
    </Screen>
  );
}

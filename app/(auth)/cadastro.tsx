import { EmptyState } from "@/components/states";
import { Screen, Text } from "@/components/ui";

export default function RegistrationScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Criar conta</Text>
      <EmptyState
        description="O cadastro estará disponível em breve."
        title="Em construção"
      />
    </Screen>
  );
}

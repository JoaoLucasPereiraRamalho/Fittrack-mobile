import { EmptyState } from "@/components/states";
import { Screen, Text } from "@/components/ui";

export default function ProfileScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Perfil</Text>
      <EmptyState
        description="Esta área estará disponível em breve."
        title="Em construção"
      />
    </Screen>
  );
}

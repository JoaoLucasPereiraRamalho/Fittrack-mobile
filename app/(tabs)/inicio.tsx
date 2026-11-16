import { EmptyState } from "@/components/states";
import { Screen, Text } from "@/components/ui";

export default function HomeScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Início</Text>
      <EmptyState
        description="Esta área estará disponível em breve."
        title="Em construção"
      />
    </Screen>
  );
}

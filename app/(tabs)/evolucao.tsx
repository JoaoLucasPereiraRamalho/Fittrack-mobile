import { EmptyState } from "@/components/states";
import { Screen, Text } from "@/components/ui";

export default function ProgressScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Evolução</Text>
      <EmptyState
        description="Esta área estará disponível em breve."
        title="Em construção"
      />
    </Screen>
  );
}

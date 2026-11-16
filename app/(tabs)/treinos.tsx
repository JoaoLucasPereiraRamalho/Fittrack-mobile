import { EmptyState } from "@/components/states";
import { Screen, Text } from "@/components/ui";

export default function WorkoutsScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Treinos</Text>
      <EmptyState
        description="Esta área estará disponível em breve."
        title="Em construção"
      />
    </Screen>
  );
}

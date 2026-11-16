import { useLocalSearchParams } from "expo-router";
import { EmptyState } from "@/components/states";
import { Screen, Text } from "@/components/ui";

export default function InviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();

  return (
    <Screen scroll>
      <Text variant="title">Convite</Text>
      <EmptyState
        description="A confirmação do convite estará disponível em breve."
        title="Convite recebido"
      />
      <Text selectable tone="textMuted" variant="caption">
        Código do convite: {token}
      </Text>
    </Screen>
  );
}

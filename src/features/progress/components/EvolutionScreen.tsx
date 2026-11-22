import { Screen, Text } from "@/components/ui";
import { HistoryList } from "./HistoryList";

/** Aba Evolução: histórico de treinos (os gráficos entram em seguida). */
export function EvolutionScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Evolução</Text>
      <Text variant="subtitle">Histórico</Text>
      <HistoryList />
    </Screen>
  );
}

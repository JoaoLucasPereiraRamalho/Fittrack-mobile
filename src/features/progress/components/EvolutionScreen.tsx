import { Screen, Text } from "@/components/ui";
import { HistoryList } from "./HistoryList";
import { ProgressChart } from "./ProgressChart";

/** Aba Evolução: gráfico semanal e histórico de treinos. */
export function EvolutionScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Evolução</Text>
      <ProgressChart />
      <Text variant="subtitle">Histórico</Text>
      <HistoryList />
    </Screen>
  );
}

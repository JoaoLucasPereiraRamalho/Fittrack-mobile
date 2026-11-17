import { useRouter } from "expo-router";
import { EmptyState } from "@/components/states";
import { Button, Screen, Text } from "@/components/ui";

export default function WorkoutsScreen() {
  const router = useRouter();

  return (
    <Screen scroll>
      <Text variant="title">Treinos</Text>
      <EmptyState
        description="Esta área estará disponível em breve."
        title="Em construção"
      />
      <Button
        label="Abrir spike de sincronização"
        onPress={() => router.push("/spike-sync")}
        variant="secondary"
      />
      <Button
        label="Abrir spike do PowerSync"
        onPress={() => router.push("/spike-powersync")}
        variant="secondary"
      />
    </Screen>
  );
}

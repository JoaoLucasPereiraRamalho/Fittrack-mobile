import { Link } from "expo-router";
import { Screen, Text } from "@/components/ui";

export default function NotFoundScreen() {
  return (
    <Screen>
      <Text variant="title">Página não encontrada</Text>
      <Text tone="textMuted">O endereço aberto não existe no aplicativo.</Text>
      <Link accessibilityRole="link" href="/">
        <Text>Voltar ao início</Text>
      </Link>
    </Screen>
  );
}

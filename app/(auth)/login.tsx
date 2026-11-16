import { Link } from "expo-router";
import { EmptyState } from "@/components/states";
import { Screen, Text } from "@/components/ui";

export default function LoginScreen() {
  return (
    <Screen scroll>
      <Text variant="title">Entrar</Text>
      <EmptyState
        description="O login estará disponível em breve."
        title="Em construção"
      />
      <Link accessibilityRole="link" href="/cadastro">
        <Text>Criar conta</Text>
      </Link>
      <Link accessibilityRole="link" href="/esqueci-senha">
        <Text>Esqueci minha senha</Text>
      </Link>
    </Screen>
  );
}

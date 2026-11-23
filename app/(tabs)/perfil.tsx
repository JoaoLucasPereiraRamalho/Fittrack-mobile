import { Link, router } from "expo-router";
import { useSession } from "@/core/session";
import { Button, Screen, Text } from "@/components/ui";
import { useLogout } from "@/features/auth";
import { unregisterFromPush, VideoDataSetting } from "@/features/profile";

export default function ProfileScreen() {
  const { user } = useSession();
  const logout = useLogout();

  return (
    <Screen scroll>
      <Text variant="title">Perfil</Text>
      {user?.name ? <Text tone="textMuted">{user.name}</Text> : null}
      <Link asChild href="/perfil/anamnese">
        <Button label="Anamnese" variant="secondary" />
      </Link>
      <Link asChild href="/perfil/medidas">
        <Button label="Medidas" variant="secondary" />
      </Link>
      <Link asChild href="/perfil/notificacoes">
        <Button label="Notificações" variant="secondary" />
      </Link>
      <Link asChild href="/perfil/privacidade">
        <Button label="Privacidade" variant="secondary" />
      </Link>
      <Link asChild href="/perfil/feedback">
        <Button label="Enviar feedback" variant="secondary" />
      </Link>
      <VideoDataSetting />
      <Button
        label="Sair"
        loading={logout.isPending}
        onPress={() =>
          // Primeiro tira o aparelho da push (ainda com a sessão), depois sai.
          void unregisterFromPush().finally(() =>
            logout.mutate(undefined, { onSettled: () => router.replace("/login") }),
          )
        }
        variant="secondary"
      />
    </Screen>
  );
}

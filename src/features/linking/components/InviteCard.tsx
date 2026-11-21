import { router, type Href } from "expo-router";
import { View } from "react-native";
import { useSession } from "@/api/session";
import { BrandLogo, Button, Notice, Screen, Text } from "@/components/ui";
import {
  useAcceptInvite,
  type ResolvedInvite,
} from "@/features/linking/api/use-invite";
import { acceptErrorMessage } from "@/features/linking/invite-messages";
import { useTheme } from "@/theme";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

interface InviteCardProps {
  invite: ResolvedInvite;
  /** Para onde ir sem conta ou sem login; cada rota sabe montar o retorno. */
  registerHref: Href;
  loginHref: Href;
}

/**
 * Design: app-convite. Aluno logado aceita aqui mesmo; sem sessão, cria a conta (já vinculada)
 * ou entra e volta para cá. O prazo do convite não aparece porque o resolve não o informa.
 */
export function InviteCard({ invite, registerHref, loginHref }: InviteCardProps) {
  const theme = useTheme();
  const session = useSession();
  const accept = useAcceptInvite();
  const trainer = invite.trainer;
  const isStudent =
    session.status === "authenticated" && session.user?.role === "STUDENT";

  if (accept.isSuccess) {
    return (
      <Screen background="ink" contentStyle={{ paddingTop: theme.spacing.xxl * 2 }}>
        <BrandLogo inverted />
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={{ color: theme.colors.onInk }} variant="display">
            Vínculo confirmado
          </Text>
          <Text tone="inkText">
            Agora você treina com {accept.data.trainer.name}. Os treinos aparecem no
            início assim que forem prescritos.
          </Text>
        </View>
        <Button label="Ir para o início" onPress={() => router.replace("/inicio")} />
      </Screen>
    );
  }

  return (
    <Screen
      background="ink"
      scroll
      contentStyle={{ paddingTop: theme.spacing.xxl * 2 }}
    >
      <BrandLogo inverted />
      <View
        style={{
          gap: theme.spacing.md,
          alignItems: "center",
          padding: theme.spacing.xl,
          borderRadius: theme.radii.xl,
          borderWidth: 1,
          borderColor: theme.colors.ink2,
          backgroundColor: theme.colors.ink2,
        }}
      >
        <View
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 72,
            height: 72,
            borderRadius: theme.radii.pill,
            backgroundColor: theme.colors.primarySoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text tone="primary" variant="title">
            {initials(trainer.name)}
          </Text>
        </View>
        <Text
          style={{ color: theme.colors.onInk, textAlign: "center" }}
          variant="title"
        >
          {trainer.name} convidou você
        </Text>
        <Text style={{ textAlign: "center" }} tone="inkText">
          CREF {trainer.cref}
          {trainer.specialties.length > 0 ? ` · ${trainer.specialties.join(", ")}` : ""}
        </Text>
        <Text style={{ textAlign: "center" }} tone="inkText">
          Acompanhe seus treinos e converse com quem prescreve pelo app.
        </Text>
      </View>
      {accept.isError ? (
        <Notice message={acceptErrorMessage(accept.error)} tone="error" />
      ) : null}
      {isStudent ? (
        <Button
          label="Aceitar convite"
          loading={accept.isPending}
          onPress={() => accept.mutate(invite.inviteId)}
        />
      ) : (
        <>
          <Button
            label="Aceitar e criar conta"
            onPress={() => router.push(registerHref)}
          />
          <Button
            label="Já tenho conta"
            onPress={() => router.push(loginHref)}
            variant="link"
          />
        </>
      )}
      <Text style={{ textAlign: "center" }} tone="inkText" variant="caption">
        Ao aceitar, quem convidou você poderá ver seus treinos e os dados de saúde que
        você informar.
      </Text>
    </Screen>
  );
}

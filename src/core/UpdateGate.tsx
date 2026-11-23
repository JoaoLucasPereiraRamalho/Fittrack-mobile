import { usePathname } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Linking, Platform, View } from "react-native";
import { configGet } from "@/api/generated/fittrack";
import { useSession } from "@/api/session";
import { onUpdateRequired } from "@/api/update-required";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { appEnv } from "@/core/env";
import { isVersionBelow } from "@/lib/version";
import { minTouchTarget, useTheme } from "@/theme";

interface Required {
  updateUrl: string | null;
}

/**
 * Versão abaixo da mínima (426 da API ou o /config na abertura): bloqueia o app numa tela de
 * atualização. A execução do treino (`/sessao`) continua liberada para terminar o que começou
 * sem rede; os registros ficam no aparelho e sobem depois de atualizar.
 */
export function UpdateGate({ children }: { children: ReactNode }) {
  const [required, setRequired] = useState<Required | null>(null);
  const pathname = usePathname();
  // Só com sessão: as telas públicas (entrar, cadastro, convite) não passam pela versão mínima.
  const signedIn = useSession().status === "authenticated";

  useEffect(
    () => onUpdateRequired((event) => setRequired({ updateUrl: event.updateUrl })),
    [],
  );

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    configGet()
      .then(({ data }) => {
        const ios = Platform.OS === "ios";
        const minimum = ios ? data.minAppVersionIos : data.minAppVersionAndroid;
        if (active && isVersionBelow(appEnv.appVersion, minimum)) {
          setRequired({
            updateUrl: ios ? data.appUpdateUrlIos : data.appUpdateUrlAndroid,
          });
        }
      })
      // Sem rede na abertura: segue; a próxima chamada que der 426 mostra a tela.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [signedIn]);

  if (!required || pathname.startsWith("/sessao")) return children;
  return <UpdateRequiredScreen updateUrl={required.updateUrl} />;
}

function UpdateRequiredScreen({ updateUrl }: { updateUrl: string | null }) {
  const theme = useTheme();
  return (
    <Screen>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          gap: theme.spacing.lg,
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: minTouchTarget * 2,
            height: minTouchTarget * 2,
            borderRadius: minTouchTarget,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.colors.soft,
          }}
        >
          <Text tone="primary" variant="title">
            ↓
          </Text>
        </View>
        <Text style={{ textAlign: "center" }} variant="title">
          Atualize o app
        </Text>
        <Text style={{ textAlign: "center" }} tone="textMuted">
          Esta versão não é mais compatível com o servidor. Atualize para continuar
          sincronizando seus treinos.
        </Text>
        <View style={{ alignSelf: "stretch", gap: theme.spacing.md }}>
          {updateUrl ? (
            <Button
              label="Abrir a loja"
              onPress={() => void Linking.openURL(updateUrl)}
            />
          ) : (
            <Notice message="Procure a versão nova na loja do seu celular." />
          )}
          <Notice message="Seus treinos salvos no celular não serão perdidos." />
        </View>
      </View>
    </Screen>
  );
}

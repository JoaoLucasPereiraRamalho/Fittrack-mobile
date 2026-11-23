import { Link } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { Button, Checkbox, Notice, Screen, Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { useConsents, useGrantConsent } from "@/features/profile/api/use-consents";
import {
  LEGAL_DOCUMENTS,
  type LegalDocumentType,
} from "@/features/profile/legal/documents";

/**
 * Com termos ou política em versão nova, as abas só abrem depois do reaceite. Sem rede (ou com a
 * consulta falhando) nada bloqueia: o treino offline continua, e a consulta volta com a conexão.
 */
export function ConsentGate({
  children,
  onLogout,
  enabled,
}: {
  children: ReactNode;
  onLogout: () => void;
  enabled: boolean;
}) {
  const consents = useConsents(enabled);
  const pending = (consents.data?.pending ?? []).filter(
    (type): type is LegalDocumentType => type in LEGAL_DOCUMENTS,
  );
  if (!enabled || !consents.data || pending.length === 0) return children;
  return (
    <ReacceptScreen
      onLogout={onLogout}
      pending={pending}
      serverVersions={{
        TERMS_OF_USE: consents.data.termsOfUseVersion,
        PRIVACY_POLICY: consents.data.privacyPolicyVersion,
      }}
    />
  );
}

function ReacceptScreen({
  pending,
  serverVersions,
  onLogout,
}: {
  pending: LegalDocumentType[];
  serverVersions: Record<LegalDocumentType, string>;
  onLogout: () => void;
}) {
  const theme = useTheme();
  const grant = useGrantConsent();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<"outdated" | "failed" | null>(null);
  const documents = pending.map((type) => LEGAL_DOCUMENTS[type]);
  // O texto deste build é mais antigo que o vigente: aceitar registraria o que não foi lido.
  const outdatedBuild = documents.some(
    (doc) => doc.version !== serverVersions[doc.type],
  );

  async function accept() {
    setError(null);
    try {
      for (const doc of documents) {
        await grant.mutateAsync({ type: doc.type, version: doc.version });
      }
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.code === "CONSENT_VERSION_OUTDATED"
          ? "outdated"
          : "failed",
      );
    }
  }

  return (
    <Screen scroll>
      <Text variant="title">Atualizamos nossos documentos</Text>
      <Text tone="textSecondary">
        Para continuar usando o FitTrack Pro, leia e aceite a versão nova:
      </Text>
      <View style={{ gap: theme.spacing.sm }}>
        {documents.map((doc) => (
          <Link asChild href={doc.path} key={doc.type}>
            <Button label={`Ler ${doc.title.toLowerCase()}`} variant="secondary" />
          </Link>
        ))}
      </View>
      {outdatedBuild || error === "outdated" ? (
        <Notice
          message="Há uma versão ainda mais nova destes documentos. Atualize o app para ler o texto atual."
          tone="error"
        />
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          {error === "failed" ? (
            <Notice
              message="Não foi possível registrar o aceite. Verifique a conexão e tente de novo."
              tone="error"
            />
          ) : null}
          <Checkbox
            checked={checked}
            label="Li e aceito as versões novas."
            onChange={setChecked}
          />
          <Button
            disabled={!checked}
            label="Aceitar e continuar"
            loading={grant.isPending}
            onPress={() => void accept()}
          />
        </View>
      )}
      <Button label="Sair da conta" onPress={onLogout} variant="link" />
    </Screen>
  );
}

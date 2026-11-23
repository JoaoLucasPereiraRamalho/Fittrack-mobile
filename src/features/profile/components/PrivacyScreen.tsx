import { Link } from "expo-router";
import { Switch, View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { formatDayTime } from "@/lib/time";
import {
  AccountDeletionSection,
  DataExportSection,
} from "@/features/profile/components/AccountSections";
import { useTheme } from "@/theme";
import {
  useAccessLog,
  useConsents,
  useGrantConsent,
  useRevokeConsent,
  type AccessLogEntry,
  type ConsentType,
} from "@/features/profile/api/use-consents";
import { PRIVACY_POLICY, TERMS_OF_USE } from "@/features/profile/legal/documents";

const RESOURCES: Record<AccessLogEntry["resource"], string> = {
  ANAMNESIS: "anamnese",
  BODY_MEASUREMENTS: "medidas",
  STUDENT_ATTACHMENT: "arquivo de saúde",
};

const formatVersion = (version: string) => version.split("-").reverse().join("/");

/** Privacidade (LGPD): documentos aceitos, consentimentos que dá para retirar e quem leu os dados de saúde. */
export function PrivacyScreen() {
  const theme = useTheme();
  const consents = useConsents();
  const grant = useGrantConsent();
  const revoke = useRevokeConsent();
  const accessLog = useAccessLog();

  if (consents.isPending) return <LoadingState message="Carregando sua privacidade" />;
  if (consents.isError) {
    return (
      <ErrorState
        description="Não foi possível carregar seus consentimentos."
        onRetry={() => void consents.refetch()}
        traceId={consents.error instanceof ApiError ? consents.error.requestId : null}
      />
    );
  }
  const byType = (type: ConsentType) =>
    consents.data.consents.find((c) => c.type === type);
  const busy = grant.isPending || revoke.isPending;
  const toggle = (type: ConsentType, value: boolean) =>
    value
      ? grant.mutate({ type, version: PRIVACY_POLICY.version })
      : revoke.mutate(type);
  const reads = accessLog.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <Screen scroll>
      <Text variant="title">Privacidade</Text>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Documentos</Text>
        {[TERMS_OF_USE, PRIVACY_POLICY].map((doc) => {
          const consent = byType(doc.type);
          return (
            <View key={doc.type} style={{ gap: theme.spacing.xs }}>
              <Link asChild href={doc.path}>
                <Button label={doc.title} variant="secondary" />
              </Link>
              <Text tone="textMuted" variant="caption">
                {consent?.version && consent.grantedAt
                  ? `Versão de ${formatVersion(consent.version)}, aceita em ${formatDayTime(consent.grantedAt)}`
                  : "Não aceito"}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Consentimentos</Text>
        <ConsentRow
          description="Anamnese, medidas e arquivos de saúde. Retirando, novos registros pedem a autorização de novo."
          disabled={busy}
          label="Uso dos dados de saúde"
          onChange={(value) => toggle("HEALTH_DATA", value)}
          value={byType("HEALTH_DATA")?.granted ?? false}
        />
        <ConsentRow
          description="E-mails da conta (senha, exportação, exclusão) chegam sempre."
          disabled={busy}
          label="Novidades e pesquisas por e-mail"
          onChange={(value) => toggle("COMMUNICATION", value)}
          value={byType("COMMUNICATION")?.granted ?? false}
        />
        {grant.isError || revoke.isError ? (
          <Notice message="Não foi possível salvar. Tente de novo." tone="error" />
        ) : null}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Quem leu seus dados de saúde</Text>
        {accessLog.isPending ? (
          <LoadingState message="Carregando acessos" />
        ) : accessLog.isError ? (
          <ErrorState
            description="Não foi possível carregar os acessos."
            onRetry={() => void accessLog.refetch()}
            traceId={
              accessLog.error instanceof ApiError ? accessLog.error.requestId : null
            }
          />
        ) : reads.length === 0 ? (
          <EmptyState title="Ninguém leu seus dados de saúde ainda" />
        ) : (
          <View
            accessibilityLabel="Acessos aos dados de saúde"
            style={{ gap: theme.spacing.xs }}
          >
            {reads.map((read) => (
              <Text key={read.id} tone="textSecondary">
                {`${formatDayTime(read.readAt)} · ${read.reader.name} leu ${RESOURCES[read.resource]}`}
              </Text>
            ))}
            {accessLog.hasNextPage ? (
              <Button
                label="Ver mais acessos"
                loading={accessLog.isFetchingNextPage}
                onPress={() => void accessLog.fetchNextPage()}
                variant="secondary"
              />
            ) : null}
          </View>
        )}
      </View>

      <DataExportSection />
      <AccountDeletionSection />
    </Screen>
  );
}

function ConsentRow({
  label,
  description,
  value,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  value: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
      <View style={{ flex: 1 }}>
        <Text variant="label">{label}</Text>
        <Text tone="textMuted" variant="caption">
          {description}
        </Text>
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        onValueChange={onChange}
        value={value}
      />
    </View>
  );
}

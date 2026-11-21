import { useState } from "react";
import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text, TextField } from "@/components/ui";
import { toNumber } from "@/features/profile/anamnesis-form";
import {
  useBodyMeasurements,
  useCreateBodyMeasurement,
  type BodyMeasurement,
} from "@/features/profile/api/use-health";
import { useTheme } from "@/theme";

const FIELDS = [
  { key: "weightKg", label: "Peso (kg)", min: 20, max: 400, required: true },
  { key: "bodyFatPercent", label: "% gordura", min: 2, max: 70 },
  { key: "waistCm", label: "Cintura (cm)", min: 1, max: 300 },
  { key: "armCm", label: "Braço (cm)", min: 1, max: 300 },
  { key: "thighCm", label: "Coxa (cm)", min: 1, max: 300 },
] as const;

type Key = (typeof FIELDS)[number]["key"];

const decimal = (value: number) =>
  value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const date = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

/** Design: app-medidas, com histórico em lista (o gráfico fica para a tela de evolução). */
export function MeasurementsScreen() {
  const theme = useTheme();
  const history = useBodyMeasurements();
  const create = useCreateBodyMeasurement();
  const [values, setValues] = useState<Record<Key, string>>({
    weightKg: "",
    bodyFatPercent: "",
    waistCm: "",
    armCm: "",
    thighCm: "",
  });
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [message, setMessage] = useState<{
    text: string;
    tone: "error" | "success";
  } | null>(null);

  async function submit() {
    setMessage(null);
    const found: Partial<Record<Key, string>> = {};
    const body: Partial<Record<Key, number>> = {};
    for (const field of FIELDS) {
      const value = toNumber(values[field.key]);
      if (value === null) {
        if ("required" in field) found[field.key] = "Informe o peso.";
        continue;
      }
      if (Number.isNaN(value) || value < field.min || value > field.max) {
        found[field.key] = `Use um valor de ${field.min} a ${field.max}.`;
        continue;
      }
      body[field.key] = value;
    }
    setErrors(found);
    if (Object.keys(found).length > 0 || body.weightKg === undefined) return;
    try {
      await create.mutateAsync({
        ...body,
        weightKg: body.weightKg,
        measuredAt: new Date().toISOString(),
      });
      setValues({
        weightKg: "",
        bodyFatPercent: "",
        waistCm: "",
        armCm: "",
        thighCm: "",
      });
      setMessage({ text: "Medida salva.", tone: "success" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        const apiErrors: Partial<Record<Key, string>> = {};
        for (const [field, list] of Object.entries(error.getFieldErrors())) {
          if (FIELDS.some((item) => item.key === field))
            apiErrors[field as Key] = list[0];
        }
        setErrors(apiErrors);
        setMessage({ text: "Revise os campos destacados.", tone: "error" });
      } else {
        setMessage({
          text: "Não foi possível salvar a medida. Tente de novo.",
          tone: "error",
        });
      }
    }
  }

  const items = history.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.md }}>
        <Text variant="subtitle">Nova medida</Text>
        {message ? <Notice message={message.text} tone={message.tone} /> : null}
        {FIELDS.map((field) => (
          <TextField
            error={errors[field.key]}
            inputMode="decimal"
            key={field.key}
            keyboardType="decimal-pad"
            label={field.label}
            onChangeText={(text) => setValues({ ...values, [field.key]: text })}
            value={values[field.key]}
          />
        ))}
        <Button
          label="Salvar medida"
          loading={create.isPending}
          onPress={() => void submit()}
        />
      </View>
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Histórico</Text>
        {history.isPending ? (
          <LoadingState message="Carregando medidas" />
        ) : history.isError ? (
          <ErrorState
            description="Não foi possível carregar suas medidas."
            onRetry={() => void history.refetch()}
            traceId={history.error instanceof ApiError ? history.error.requestId : null}
          />
        ) : items.length === 0 ? (
          <EmptyState
            description="Registre seu peso para acompanhar a evolução."
            title="Nenhuma medida ainda"
          />
        ) : (
          items.map((item, index) => (
            <MeasurementRow item={item} key={item.id} previous={items[index + 1]} />
          ))
        )}
        {history.hasNextPage ? (
          <Button
            label="Ver mais"
            loading={history.isFetchingNextPage}
            onPress={() => void history.fetchNextPage()}
            variant="secondary"
          />
        ) : null}
      </View>
    </Screen>
  );
}

function MeasurementRow({
  item,
  previous,
}: {
  item: BodyMeasurement;
  previous?: BodyMeasurement;
}) {
  const theme = useTheme();
  const delta = previous ? item.weightKg - previous.weightKg : null;
  const details = [
    item.bodyFatPercent !== null ? `${decimal(item.bodyFatPercent)}% gordura` : null,
    item.waistCm !== null ? `cintura ${decimal(item.waistCm)} cm` : null,
    item.armCm !== null ? `braço ${decimal(item.armCm)} cm` : null,
    item.thighCm !== null ? `coxa ${decimal(item.thighCm)} cm` : null,
  ].filter(Boolean);
  return (
    <View
      accessible
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radii.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text variant="label">{decimal(item.weightKg)} kg</Text>
        <Text tone="textMuted" variant="caption">
          {date(item.measuredAt)}
        </Text>
      </View>
      {delta !== null && delta !== 0 ? (
        <Text tone={delta < 0 ? "success" : "textSecondary"} variant="caption">
          {delta < 0 ? "−" : "+"}
          {decimal(Math.abs(delta))} kg desde a anterior
        </Text>
      ) : null}
      {details.length > 0 ? (
        <Text tone="textMuted" variant="caption">
          {details.join(" · ")}
        </Text>
      ) : null}
    </View>
  );
}

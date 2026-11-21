import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { ApiError } from "@/api/errors";
import { ErrorState, LoadingState } from "@/components/states";
import { Button, Checkbox, Notice, Screen, Text, TextField } from "@/components/ui";
import { clearAnamnesisDraft, loadAnamnesisDraft, saveAnamnesisDraft } from "@/db";
import {
  bodyFromForm,
  EMPTY_FORM,
  formFieldOf,
  formFromAnamnesis,
  localErrors,
  STEPS,
  type AnamnesisFormValues,
} from "@/features/profile/anamnesis-form";
import {
  useAnamnesis,
  useSaveAnamnesis,
  type Anamnesis,
} from "@/features/profile/api/use-health";
import { minTouchTarget, useTheme } from "@/theme";

type Field = keyof AnamnesisFormValues;
type Errors = Partial<Record<Field | "acceptedHealthDataTerms", string>>;

const FIELDS: Record<
  Exclude<Field, "level">,
  { label: string; hint?: string; numeric?: boolean; multiline?: boolean }
> = {
  goal: { label: "Objetivo principal" },
  desiredFrequencyPerWeek: {
    label: "Quantos dias por semana quer treinar",
    numeric: true,
  },
  yearsTraining: { label: "Há quantos anos treina", numeric: true },
  injuries: { label: "Lesões ou dores", hint: "Uma por linha.", multiline: true },
  conditions: { label: "Condições de saúde", hint: "Uma por linha.", multiline: true },
  medications: { label: "Medicamentos em uso", hint: "Um por linha.", multiline: true },
  surgeries: { label: "Cirurgias", hint: "Uma por linha.", multiline: true },
  familyHistory: {
    label: "Histórico familiar",
    hint: "Ex.: diabetes, hipertensão.",
    multiline: true,
  },
  restrictions: {
    label: "Restrições médicas",
    hint: "Movimentos ou cargas a evitar.",
    multiline: true,
  },
  previousTraining: { label: "Histórico de treino", multiline: true },
  routine: { label: "Rotina", hint: "Ex.: trabalho sentado, turnos.", multiline: true },
  sleepHours: { label: "Horas de sono por noite", numeric: true },
  waterLitersPerDay: { label: "Água por dia (litros)", numeric: true },
  supplements: { label: "Suplementos", hint: "Um por linha.", multiline: true },
};

const LEVELS = [
  { value: "BEGINNER", label: "Iniciante" },
  { value: "INTERMEDIATE", label: "Intermediário" },
  { value: "ADVANCED", label: "Avançado" },
] as const;

function stepOf(field: string): number {
  const index = STEPS.findIndex((step) =>
    (step.fields as readonly string[]).includes(field),
  );
  return index === -1 ? STEPS.length - 1 : index;
}

/** Design: app-anamnese. Em etapas, com rascunho no aparelho até salvar na API. */
export function AnamnesisScreen() {
  const anamnesis = useAnamnesis();
  if (anamnesis.isPending) return <LoadingState message="Carregando sua anamnese" />;
  if (anamnesis.isError) {
    return (
      <Screen>
        <ErrorState
          description="Não foi possível carregar sua anamnese."
          onRetry={() => void anamnesis.refetch()}
          traceId={
            anamnesis.error instanceof ApiError ? anamnesis.error.requestId : null
          }
        />
      </Screen>
    );
  }
  return <AnamnesisForm current={anamnesis.data} />;
}

function AnamnesisForm({ current }: { current: Anamnesis | null }) {
  const theme = useTheme();
  const save = useSaveAnamnesis();
  const [values, setValues] = useState<AnamnesisFormValues | null>(null);
  const [step, setStep] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<{
    text: string;
    tone: "error" | "success";
  } | null>(null);
  const [restored, setRestored] = useState(false);
  const firstTime = current === null;

  // Rascunho do aparelho vale mais que a versão do servidor: é o que o aluno estava digitando.
  useEffect(() => {
    let active = true;
    loadAnamnesisDraft()
      .then((draft) => {
        if (!active) return;
        if (draft) {
          setRestored(true);
          setValues({
            ...EMPTY_FORM,
            ...(JSON.parse(draft.content) as Partial<AnamnesisFormValues>),
          });
          setStep(Math.min(Math.max(draft.step, 0), STEPS.length - 1));
        } else {
          setValues(formFromAnamnesis(current));
        }
      })
      .catch(() => active && setValues(formFromAnamnesis(current)));
    return () => {
      active = false;
    };
  }, [current]);

  useEffect(() => {
    if (!values) return;
    const timer = setTimeout(() => {
      void saveAnamnesisDraft({
        step,
        content: JSON.stringify(values),
        updatedAt: new Date().toISOString(),
      }).catch(() => undefined);
    }, 400);
    return () => clearTimeout(timer);
  }, [values, step]);

  if (!values) return <LoadingState message="Carregando sua anamnese" />;

  const set = (field: Field, value: string) => {
    setValues({ ...values, [field]: value });
    if (errors[field]) setErrors({ ...errors, [field]: undefined });
  };

  const goTo = (next: number) => {
    const local = localErrors(values);
    const blocking = STEPS[step]!.fields.filter((field) => local[field]);
    if (next > step && blocking.length > 0) {
      setErrors({ ...errors, ...local });
      return;
    }
    setMessage(null);
    setStep(next);
  };

  async function submit() {
    setMessage(null);
    const local = localErrors(values!);
    if (Object.keys(local).length > 0) {
      setErrors(local);
      setStep(stepOf(Object.keys(local)[0]!));
      return;
    }
    if (firstTime && !accepted) {
      setErrors({
        acceptedHealthDataTerms: "Autorize o uso dos dados de saúde para salvar.",
      });
      return;
    }
    try {
      await save.mutateAsync(bodyFromForm(values!, current, firstTime && accepted));
      await clearAnamnesisDraft().catch(() => undefined);
      setRestored(false);
      setErrors({});
      setMessage({
        text: "Anamnese salva. Seu treinador já pode ver.",
        tone: "success",
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        const found: Errors = {};
        for (const [field, list] of Object.entries(error.getFieldErrors())) {
          const target = formFieldOf(field);
          if (target) found[target] ??= list[0];
        }
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) setStep(stepOf(first));
        setMessage({ text: "Revise os campos destacados.", tone: "error" });
      } else if (error instanceof ApiError && error.code === "NETWORK_ERROR") {
        setMessage({
          text: "Sem conexão. Suas respostas ficaram salvas no aparelho; tente de novo depois.",
          tone: "error",
        });
      } else {
        setMessage({ text: "Não foi possível salvar. Tente de novo.", tone: "error" });
      }
    }
  }

  const stepInfo = STEPS[step]!;
  const last = step === STEPS.length - 1;

  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text tone="textMuted" variant="label">
            Etapa {step + 1} de {STEPS.length}
          </Text>
          <Text tone="textMuted" variant="label">
            {stepInfo.title}
          </Text>
        </View>
        <View
          accessibilityLabel={`Etapa ${step + 1} de ${STEPS.length}`}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }}
          style={{
            height: 6,
            borderRadius: theme.radii.pill,
            backgroundColor: theme.colors.soft,
          }}
        >
          <View
            style={{
              height: 6,
              width: `${((step + 1) / STEPS.length) * 100}%`,
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.primary,
            }}
          />
        </View>
      </View>
      {restored ? (
        <Notice message="Continuamos de onde você parou (rascunho no aparelho)." />
      ) : null}
      {message ? <Notice message={message.text} tone={message.tone} /> : null}
      {stepInfo.fields.map((field) =>
        field === "level" ? (
          <View
            accessibilityRole="radiogroup"
            key={field}
            style={{ gap: theme.spacing.xs }}
          >
            <Text variant="label">Nível de experiência</Text>
            <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
              {LEVELS.map((level) => (
                <Pressable
                  accessibilityLabel={level.label}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: values.level === level.value }}
                  key={level.value}
                  onPress={() =>
                    set("level", values.level === level.value ? "" : level.value)
                  }
                  style={{
                    flex: 1,
                    minHeight: minTouchTarget,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: theme.radii.md,
                    borderWidth: 1,
                    borderColor:
                      values.level === level.value
                        ? theme.colors.primary
                        : theme.colors.border,
                    backgroundColor:
                      values.level === level.value
                        ? theme.colors.primarySoft
                        : theme.colors.surface,
                  }}
                >
                  <Text variant="label">{level.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <View key={field} style={{ gap: theme.spacing.xs }}>
            <TextField
              error={errors[field]}
              inputMode={FIELDS[field].numeric ? "decimal" : "text"}
              keyboardType={FIELDS[field].numeric ? "decimal-pad" : "default"}
              label={FIELDS[field].label}
              multiline={FIELDS[field].multiline}
              onChangeText={(text) => set(field, text)}
              style={
                FIELDS[field].multiline
                  ? { minHeight: 96, textAlignVertical: "top" }
                  : undefined
              }
              value={values[field]}
            />
            {FIELDS[field].hint ? (
              <Text tone="textMuted" variant="caption">
                {FIELDS[field].hint}
              </Text>
            ) : null}
          </View>
        ),
      )}
      {last && firstTime ? (
        <Checkbox
          checked={accepted}
          error={errors.acceptedHealthDataTerms}
          label="Autorizo o uso dos meus dados de saúde para o acompanhamento do treino."
          onChange={(checked) => {
            setAccepted(checked);
            setErrors({ ...errors, acceptedHealthDataTerms: undefined });
          }}
        />
      ) : null}
      <Notice message="Seus dados de saúde são sensíveis: ficam cifrados e só você e seu treinador têm acesso. Cada leitura do treinador fica registrada." />
      <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
        {step > 0 ? (
          <View style={{ flex: 1 }}>
            <Button label="Voltar" onPress={() => goTo(step - 1)} variant="secondary" />
          </View>
        ) : null}
        <View style={{ flex: 2 }}>
          {last ? (
            <Button
              label="Salvar"
              loading={save.isPending}
              onPress={() => void submit()}
            />
          ) : (
            <Button label="Continuar" onPress={() => goTo(step + 1)} />
          )}
        </View>
      </View>
    </Screen>
  );
}

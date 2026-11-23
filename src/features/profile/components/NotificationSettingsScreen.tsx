import { useState } from "react";
import { Switch, View } from "react-native";
import { ApiError } from "@/api/errors";
import { ErrorState, LoadingState } from "@/components/states";
import { Button, Checkbox, Notice, Screen, Text, TextField } from "@/components/ui";
import { useTheme } from "@/theme";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
  type NotificationPreferences,
} from "@/features/profile/api/use-notification-preferences";
import {
  registerForPush,
  type PushConfig,
  type PushStatus,
} from "@/features/profile/push/push-registration";

type Weekday = NotificationPreferences["workoutReminder"]["weekdays"][number];

const CATEGORIES: {
  key: keyof NotificationPreferences["categories"];
  label: string;
}[] = [
  { key: "newWorkout", label: "Treino novo do treinador" },
  { key: "messages", label: "Mensagens" },
  { key: "workoutReminder", label: "Lembrete de treino" },
  { key: "streakAtRisk", label: "Sequência em risco" },
  { key: "achievements", label: "Conquistas" },
];

const WEEKDAYS: { key: Weekday; label: string }[] = [
  { key: "MON", label: "Segunda" },
  { key: "TUE", label: "Terça" },
  { key: "WED", label: "Quarta" },
  { key: "THU", label: "Quinta" },
  { key: "FRI", label: "Sexta" },
  { key: "SAT", label: "Sábado" },
  { key: "SUN", label: "Domingo" },
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const PUSH_MESSAGES: Partial<Record<PushStatus, string>> = {
  registered: "Este celular vai receber as notificações.",
  denied: "Notificações bloqueadas. Libere nas configurações do celular.",
  failed: "Não foi possível ativar agora. Tente de novo com internet.",
  unavailable:
    "As notificações no celular ainda não estão configuradas nesta versão do app.",
};

/**
 * Preferências de notificação (GET/PATCH /me/preferences). O servidor decide o que vira push; aqui
 * o aluno só escolhe categorias, lembrete e horário silencioso. Horários no fuso do aluno.
 */
export function NotificationSettingsScreen({ config }: { config: PushConfig }) {
  const theme = useTheme();
  const current = useNotificationPreferences();
  const save = useUpdateNotificationPreferences();
  // O que o aluno está editando; antes da primeira mudança, é o que veio do servidor.
  const [edited, setDraft] = useState<NotificationPreferences | null>(null);
  const draft = edited ?? current.data ?? null;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [push, setPush] = useState<PushStatus | null>(null);
  const [saved, setSaved] = useState(false);

  if (current.isPending) {
    return <LoadingState message="Carregando preferências" />;
  }
  if (current.isError || !draft) {
    return (
      <ErrorState
        description="Não foi possível carregar suas preferências."
        onRetry={() => void current.refetch()}
        traceId={current.error instanceof ApiError ? current.error.requestId : null}
      />
    );
  }

  const update = (next: Partial<NotificationPreferences>) => {
    setSaved(false);
    setDraft({ ...draft, ...next });
  };

  const submit = () => {
    const local: Record<string, string> = {};
    if (draft.workoutReminder.time && !TIME.test(draft.workoutReminder.time)) {
      local["workoutReminder.time"] = "Use o formato HH:MM, por exemplo 18:30.";
    }
    if (draft.quietHours && !TIME.test(draft.quietHours.start)) {
      local["quietHours.start"] = "Use o formato HH:MM.";
    }
    if (draft.quietHours && !TIME.test(draft.quietHours.end)) {
      local["quietHours.end"] = "Use o formato HH:MM.";
    }
    setErrors(local);
    if (Object.keys(local).length > 0) return;
    save.mutate(draft, {
      onSuccess: () => setSaved(true),
      onError: (error) => {
        if (error instanceof ApiError && error.status === 422) {
          setErrors(
            Object.fromEntries(
              Object.entries(error.getFieldErrors()).map(([field, messages]) => [
                field,
                messages[0] ?? "Valor inválido.",
              ]),
            ),
          );
        }
      },
    });
  };

  return (
    <Screen scroll>
      <Text variant="title">Notificações</Text>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Neste celular</Text>
        <Button
          label="Ativar notificações no celular"
          onPress={() => void registerForPush(config, { ask: true }).then(setPush)}
          variant="secondary"
        />
        {push && PUSH_MESSAGES[push] ? (
          <Notice
            message={PUSH_MESSAGES[push]}
            tone={push === "registered" ? "success" : "info"}
          />
        ) : null}
      </View>

      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="subtitle">O que avisar</Text>
        {CATEGORIES.map((category) => (
          <ToggleRow
            key={category.key}
            label={category.label}
            onChange={(value) =>
              update({ categories: { ...draft.categories, [category.key]: value } })
            }
            value={draft.categories[category.key]}
          />
        ))}
        <ToggleRow
          description="Desligado, a notificação de mensagem não mostra o texto."
          label="Mostrar o texto das mensagens"
          onChange={(value) => update({ messagePreview: value })}
          value={draft.messagePreview}
        />
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Lembrete de treino</Text>
        <TextField
          error={errors["workoutReminder.time"]}
          keyboardType="numbers-and-punctuation"
          label="Horário (HH:MM, vazio desliga)"
          maxLength={5}
          onChangeText={(text) =>
            update({
              workoutReminder: { ...draft.workoutReminder, time: text.trim() || null },
            })
          }
          value={draft.workoutReminder.time ?? ""}
        />
        {WEEKDAYS.map((day) => (
          <Checkbox
            checked={draft.workoutReminder.weekdays.includes(day.key)}
            key={day.key}
            label={day.label}
            onChange={(checked) =>
              update({
                workoutReminder: {
                  ...draft.workoutReminder,
                  weekdays: checked
                    ? [...draft.workoutReminder.weekdays, day.key]
                    : draft.workoutReminder.weekdays.filter((d) => d !== day.key),
                },
              })
            }
          />
        ))}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <ToggleRow
          description="Nesse intervalo nenhuma notificação toca no celular."
          label="Horário silencioso"
          onChange={(value) =>
            update({ quietHours: value ? { start: "22:00", end: "08:00" } : null })
          }
          value={draft.quietHours !== null}
        />
        {draft.quietHours ? (
          <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
            <View style={{ flex: 1 }}>
              <TextField
                error={errors["quietHours.start"]}
                label="Das"
                maxLength={5}
                onChangeText={(text) =>
                  update({
                    quietHours: {
                      start: text.trim(),
                      end: draft.quietHours?.end ?? "",
                    },
                  })
                }
                value={draft.quietHours.start}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                error={errors["quietHours.end"]}
                label="Até"
                maxLength={5}
                onChangeText={(text) =>
                  update({
                    quietHours: {
                      start: draft.quietHours?.start ?? "",
                      end: text.trim(),
                    },
                  })
                }
                value={draft.quietHours.end}
              />
            </View>
          </View>
        ) : null}
      </View>

      {save.isError &&
      !(save.error instanceof ApiError && save.error.status === 422) ? (
        <Notice
          message="Não foi possível salvar. Verifique a conexão e tente de novo."
          tone="error"
        />
      ) : null}
      {saved ? <Notice message="Preferências salvas." tone="success" /> : null}
      <Button label="Salvar" loading={save.isPending} onPress={submit} />
    </Screen>
  );
}

function ToggleRow({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
      <View style={{ flex: 1 }}>
        <Text variant="label">{label}</Text>
        {description ? (
          <Text tone="textMuted" variant="caption">
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityRole="switch"
        accessibilityState={{ checked: value }}
        onValueChange={onChange}
        value={value}
      />
    </View>
  );
}

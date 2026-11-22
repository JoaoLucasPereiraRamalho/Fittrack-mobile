import { useKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { EmptyState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { saveCurrentItem, type LocalSet } from "@/db";
import { minTouchTarget, useTheme } from "@/theme";
import {
  useActiveSession,
  useInvalidateExecution,
} from "@/features/execution/hooks/use-active-session";
import {
  useDeleteSet,
  usePreviousSets,
  useSaveSet,
} from "@/features/execution/hooks/use-set-logging";
import { progressLabel, progressOf } from "@/features/execution/progress";
import {
  formatKg,
  parseDecimal,
  SET_LIMITS,
  prefillFor,
  stepLoad,
  stepReps,
  validateSet,
} from "@/features/execution/set-input";
import { actualRest } from "@/features/execution/rest";
import { ItemActions } from "./ItemActions";
import { RestTimer } from "./RestTimer";
import { Stepper } from "./Stepper";

interface Form {
  /** Série sendo corrigida; null = próxima série. */
  editing: LocalSet | null;
  load: string;
  reps: string;
}

const show = (value: number) => String(value).replace(".", ",");

/**
 * Registro de séries: carga e repetições já vêm preenchidas, então concluir a série é um toque
 * (ajustar a carga, mais um). Tocar numa série feita permite corrigir ou apagar.
 */
export function ExerciseLogScreen({ prescribedItemId }: { prescribedItemId: string }) {
  // Na academia o aparelho fica apoiado: a tela não apaga entre as séries.
  useKeepAwake("workout");
  const theme = useTheme();
  const active = useActiveSession();
  const invalidate = useInvalidateExecution();
  const sessionId = active.data?.session.id;
  const currentSaved = active.data?.currentItemId === prescribedItemId;
  const item = active.data?.plan?.items.find((i) => i.id === prescribedItemId);
  const state = active.data?.session.items.find(
    (i) => i.prescribedItemId === prescribedItemId,
  );
  const exerciseId = state?.substituteExerciseId ?? item?.exerciseId;
  const previous = usePreviousSets(exerciseId, sessionId);
  const save = useSaveSet();
  const remove = useDeleteSet();
  const [form, setForm] = useState<Form | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  useEffect(() => {
    if (sessionId && !currentSaved) {
      void saveCurrentItem(sessionId, prescribedItemId).then(invalidate);
    }
  }, [sessionId, prescribedItemId, currentSaved, invalidate]);

  if (active.isPending || previous.isPending) {
    return <LoadingState message="Abrindo o exercício" />;
  }
  if (!active.data || !item || !exerciseId) {
    return (
      <Screen>
        <EmptyState title="Exercício fora do treino em andamento" />
      </Screen>
    );
  }

  const { session, exercises } = active.data;
  const exercise = exercises.get(exerciseId);
  const sets = session.sets.filter(
    (s) => s.prescribedItemId === item.id && s.exerciseId === exerciseId,
  );
  const regular = sets.filter((s) => !s.isExtra);
  const nextNumber = sets.length + 1;
  const isExtra = regular.length >= item.sets;
  const prefill = prefillFor(item, nextNumber, sets, previous.data ?? []);
  const current: Form = form ?? {
    editing: null,
    load: show(prefill.loadKg),
    reps: show(prefill.reps),
  };
  const draft = {
    loadKg: parseDecimal(current.load),
    reps: parseDecimal(current.reps),
  };
  const errors = validateSet(draft);
  const invalid = Object.keys(errors).length > 0;

  const lastDone = sets.at(-1)?.completedAt ?? null;
  const items = active.data.plan?.items ?? [];
  const nextItem = items[items.findIndex((i) => i.id === item.id) + 1];
  const finishedHere = regular.length >= item.sets;
  const skipped = state?.skipped === true;

  const submit = () => {
    if (invalid) return;
    const editing = current.editing;
    const completedAt = editing ? new Date(editing.completedAt) : new Date();
    save.mutate(
      {
        id: editing?.id,
        sessionId: session.id,
        prescribedItemId: item.id,
        exerciseId,
        setNumber: editing?.setNumber ?? nextNumber,
        loadKg: draft.loadKg,
        reps: draft.reps,
        actualRestSeconds: editing
          ? editing.actualRestSeconds
          : actualRest(lastDone, completedAt),
        isExtra: editing?.isExtra ?? isExtra,
        completedAt,
      },
      {
        onSuccess: (saved) => {
          setForm(null);
          setAnnouncement(
            editing
              ? `Série ${saved.setNumber} corrigida.`
              : `Série ${saved.setNumber} registrada: ${formatKg(saved.loadKg)} × ${saved.reps}.`,
          );
        },
      },
    );
  };

  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title">{exercise?.name ?? "Exercício"}</Text>
        <Text tone="textMuted">
          {`${item.sets} × ${item.repsMin === item.repsMax ? item.repsMin : `${item.repsMin}–${item.repsMax}`} · ${item.restSeconds} s de descanso`}
        </Text>
        <Text tone="textSecondary">{progressLabel(progressOf(session, item))}</Text>
      </View>

      {announcement ? <Notice message={announcement} tone="success" /> : null}
      {lastDone && !current.editing && !skipped ? (
        <RestTimer
          key={lastDone}
          lastCompletedAt={lastDone}
          restSeconds={item.restSeconds}
        />
      ) : null}
      {(finishedHere || state?.skipped) && !current.editing ? (
        <Button
          label={nextItem ? "Próximo exercício" : "Voltar ao treino"}
          onPress={() =>
            router.replace(nextItem ? `/sessao/exercicio/${nextItem.id}` : "/sessao")
          }
        />
      ) : null}
      <ItemActions
        alternatives={exercises.get(item.exerciseId)?.alternatives ?? []}
        item={item}
        prescribed={exercises.get(item.exerciseId)}
        sessionId={session.id}
        state={state}
      />
      {save.isError ? (
        <Notice
          message="Não foi possível salvar a série no aparelho. Tente de novo."
          tone="error"
        />
      ) : null}

      {skipped ? null : (
        <View style={{ gap: theme.spacing.md }}>
          <Text variant="subtitle">
            {current.editing
              ? `Corrigir série ${current.editing.setNumber}`
              : isExtra
                ? `Série extra ${nextNumber}`
                : `Série ${nextNumber} de ${item.sets}`}
          </Text>
          <Stepper
            error={errors.loadKg}
            keyboardType="decimal-pad"
            label="Carga"
            onChangeText={(load) => setForm({ ...current, load })}
            onStep={(direction) =>
              setForm({
                ...current,
                load: show(
                  stepLoad(Number.isFinite(draft.loadKg) ? draft.loadKg : 0, direction),
                ),
              })
            }
            atMax={draft.loadKg >= SET_LIMITS.maxLoadKg}
            atMin={!(draft.loadKg > SET_LIMITS.minLoadKg)}
            unit="kg"
            value={current.load}
          />
          <Stepper
            error={errors.reps}
            keyboardType="number-pad"
            label="Repetições"
            onChangeText={(reps) => setForm({ ...current, reps })}
            onStep={(direction) =>
              setForm({
                ...current,
                reps: show(
                  stepReps(Number.isFinite(draft.reps) ? draft.reps : 1, direction),
                ),
              })
            }
            atMax={draft.reps >= SET_LIMITS.maxReps}
            atMin={!(draft.reps > SET_LIMITS.minReps)}
            unit="reps"
            value={current.reps}
          />
          <Button
            disabled={invalid}
            label={current.editing ? "Salvar correção" : "Concluir série"}
            loading={save.isPending}
            onPress={submit}
            style={{ minHeight: minTouchTarget * 1.5 }}
          />
          {current.editing ? (
            <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Cancelar"
                  onPress={() => setForm(null)}
                  variant="secondary"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Apagar série"
                  loading={remove.isPending}
                  onPress={() => {
                    const target = current.editing;
                    if (!target) return;
                    remove.mutate(
                      { sessionId: session.id, setId: target.id },
                      {
                        onSuccess: () => {
                          setForm(null);
                          setAnnouncement(`Série ${target.setNumber} apagada.`);
                        },
                      },
                    );
                  }}
                  variant="secondary"
                />
              </View>
            </View>
          ) : null}
        </View>
      )}

      <View accessibilityLabel="Séries feitas" style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Séries feitas</Text>
        {sets.length === 0 ? (
          <Text tone="textMuted">Nenhuma série registrada ainda.</Text>
        ) : (
          sets.map((set) => (
            <Pressable
              accessibilityHint="Corrige ou apaga esta série"
              accessibilityLabel={`Série ${set.setNumber}${set.isExtra ? " extra" : ""}: ${formatKg(set.loadKg)}, ${set.reps} repetições`}
              accessibilityRole="button"
              key={set.id}
              onPress={() =>
                setForm({ editing: set, load: show(set.loadKg), reps: show(set.reps) })
              }
              style={({ pressed }) => ({
                minHeight: minTouchTarget,
                justifyContent: "center",
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: pressed ? theme.colors.soft : theme.colors.surface,
              })}
            >
              <Text>{`Série ${set.setNumber}${set.isExtra ? " (extra)" : ""}: ${formatKg(set.loadKg)} × ${set.reps}`}</Text>
            </Pressable>
          ))
        )}
      </View>
    </Screen>
  );
}

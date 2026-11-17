import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { ErrorState, LoadingState } from "@/components/states";
import { Button, Screen, Text } from "@/components/ui";
import { SPIKE_TOTAL_SETS } from "@/sync/spike/fixture";
import type { SpikeSync } from "@/sync/spike/database";
import {
  currentWorkout,
  finishWorkout,
  recordNextSet,
  startWorkout,
  type SpikeWorkout,
} from "@/sync/spike/workout";
import type { SyncState } from "@/sync/sync-engine";
import { useTheme } from "@/theme";

interface SpikeSyncScreenProps {
  open: () => Promise<SpikeSync>;
}

type Loaded =
  { status: "ready"; sync: SpikeSync } | { status: "loading" } | { status: "error" };

/** Tela do spike FT-5: registra as 20 séries do cenário offline e mostra a fila esvaziando. */
export function SpikeSyncScreen({ open }: SpikeSyncScreenProps) {
  const theme = useTheme();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [workout, setWorkout] = useState<SpikeWorkout | null>(null);
  const [sync, setSync] = useState<SyncState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    open().then(
      async (opened) => {
        const initial = await currentWorkout(opened.db);
        if (!active) return;
        setWorkout(initial);
        setLoaded({ status: "ready", sync: opened });
      },
      () => {
        if (active) setLoaded({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [open, attempt]);

  useEffect(() => {
    if (loaded.status !== "ready") return;
    return loaded.sync.engine.subscribe(setSync);
  }, [loaded]);

  const act = useCallback(
    async (action: (opened: SpikeSync) => Promise<unknown>) => {
      if (loaded.status !== "ready") return;
      setBusy(true);
      try {
        await action(loaded.sync);
        setWorkout(await currentWorkout(loaded.sync.db));
      } finally {
        setBusy(false);
      }
      void loaded.sync.engine.kick();
    },
    [loaded],
  );

  if (loaded.status === "loading") return <LoadingState />;
  if (loaded.status === "error" || !workout) {
    return (
      <Screen>
        <ErrorState
          description="Não foi possível abrir o banco local do spike."
          onRetry={() => {
            setLoaded({ status: "loading" });
            setAttempt((n) => n + 1);
          }}
        />
      </Screen>
    );
  }

  const inProgress = workout.sessionId !== null && !workout.finished;
  const sessionId = workout.sessionId;

  return (
    <Screen scroll>
      <Text variant="title">Spike de sincronização</Text>
      <View accessibilityLiveRegion="polite" style={{ gap: theme.spacing.xs }}>
        <Text>Conexão: {sync?.online === false ? "sem rede" : "online"}</Text>
        <Text>
          Séries registradas: {workout.setsDone} de {SPIKE_TOTAL_SETS}
        </Text>
        <Text>Na fila: {sync?.pending ?? 0}</Text>
        <Text>Recusadas: {sync?.rejected ?? 0}</Text>
        {sync?.lastError ? (
          <Text tone="textMuted">Última falha: {sync.lastError}</Text>
        ) : null}
        {sync?.syncing ? <Text tone="textMuted">Sincronizando…</Text> : null}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        {inProgress && sessionId ? (
          <>
            <Button
              disabled={busy || workout.setsDone >= SPIKE_TOTAL_SETS}
              label={`Registrar série ${Math.min(workout.setsDone + 1, SPIKE_TOTAL_SETS)}`}
              onPress={() => void act(({ db }) => recordNextSet(db, sessionId))}
            />
            <Button
              disabled={busy}
              label="Finalizar treino"
              onPress={() => void act(({ db }) => finishWorkout(db, sessionId))}
              variant="secondary"
            />
          </>
        ) : (
          <Button
            disabled={busy}
            label={workout.finished ? "Começar outro treino" : "Começar treino"}
            onPress={() => void act(({ db }) => startWorkout(db))}
          />
        )}
        <Button
          disabled={busy}
          label="Sincronizar agora"
          onPress={() => void loaded.sync.engine.kick()}
          variant="secondary"
        />
      </View>
    </Screen>
  );
}

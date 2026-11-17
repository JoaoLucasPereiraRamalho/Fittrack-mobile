import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { ErrorState, LoadingState } from "@/components/states";
import { Button, Screen, Text } from "@/components/ui";
import { SPIKE_TOTAL_SETS } from "@/sync/spike/fixture";
import type { SpikePowerSync } from "@/sync/spike-powersync/database";
import {
  currentWorkout,
  finishWorkout,
  recordNextSet,
  startWorkout,
  type PowerSyncWorkout,
} from "@/sync/spike-powersync/workout";
import { useTheme } from "@/theme";

interface PowerSyncSpikeScreenProps {
  open: () => Promise<SpikePowerSync>;
}

interface Snapshot {
  workout: PowerSyncWorkout;
  queued: number;
  connected: boolean;
  uploading: boolean;
  lastSyncedAt: Date | undefined;
  uploadError: string | null;
  rejected: number;
}

type Loaded =
  | { status: "ready"; sync: SpikePowerSync }
  | { status: "loading" }
  | { status: "error" };

/** Mesmo cenário de 20 séries do spike, com o PowerSync no lugar da fila própria. */
export function PowerSyncSpikeScreen({ open }: PowerSyncSpikeScreenProps) {
  const theme = useTheme();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (sync: SpikePowerSync) => {
    const { db } = sync;
    const status = db.currentStatus;
    setSnapshot({
      workout: await currentWorkout(db),
      queued: (await db.getUploadQueueStats()).count,
      connected: status.connected,
      uploading: status.dataFlowStatus.uploading ?? false,
      lastSyncedAt: status.lastSyncedAt,
      uploadError: status.dataFlowStatus.uploadError?.message ?? null,
      rejected: sync.rejected.length,
    });
  }, []);

  useEffect(() => {
    let active = true;
    open().then(
      async (sync) => {
        await refresh(sync);
        if (active) setLoaded({ status: "ready", sync });
      },
      () => {
        if (active) setLoaded({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [open, attempt, refresh]);

  useEffect(() => {
    if (loaded.status !== "ready") return;
    const { sync } = loaded;
    return sync.db.registerListener({ statusChanged: () => void refresh(sync) });
  }, [loaded, refresh]);

  const act = useCallback(
    async (action: (sync: SpikePowerSync) => Promise<unknown>) => {
      if (loaded.status !== "ready") return;
      setBusy(true);
      try {
        await action(loaded.sync);
        await refresh(loaded.sync);
      } finally {
        setBusy(false);
      }
    },
    [loaded, refresh],
  );

  if (loaded.status === "loading" || (loaded.status === "ready" && !snapshot)) {
    return <LoadingState />;
  }
  if (loaded.status === "error" || !snapshot) {
    return (
      <Screen>
        <ErrorState
          description="Não foi possível abrir o banco do PowerSync."
          onRetry={() => {
            setLoaded({ status: "loading" });
            setAttempt((n) => n + 1);
          }}
        />
      </Screen>
    );
  }

  const { workout } = snapshot;
  const sessionId = workout.sessionId;
  const inProgress = sessionId !== null && !workout.finished;

  return (
    <Screen scroll>
      <Text variant="title">Spike PowerSync</Text>
      <View accessibilityLiveRegion="polite" style={{ gap: theme.spacing.xs }}>
        <Text>Serviço: {snapshot.connected ? "conectado" : "desconectado"}</Text>
        <Text>
          Séries registradas: {workout.setsDone} de {SPIKE_TOTAL_SETS}
        </Text>
        <Text>Na fila de envio: {snapshot.queued}</Text>
        <Text>Recusadas: {snapshot.rejected}</Text>
        {snapshot.uploadError ? (
          <Text tone="textMuted">Última falha: {snapshot.uploadError}</Text>
        ) : null}
        {snapshot.uploading ? <Text tone="textMuted">Enviando…</Text> : null}
        <Text tone="textMuted">
          Última sincronização:{" "}
          {snapshot.lastSyncedAt?.toLocaleTimeString("pt-BR") ?? "nunca"}
        </Text>
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        {inProgress ? (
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
      </View>
    </Screen>
  );
}

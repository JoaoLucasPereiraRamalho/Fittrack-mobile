import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SectionList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ErrorState, LoadingState } from "@/components/states";
import { Screen, Text } from "@/components/ui";
import { recordPerfSet, removePerfSet, writeBulkPerfSets } from "@/db/spike-perf";
import type { LocalDatabase } from "@/db/types";
import { useTheme } from "@/theme";
import { PerfPanel } from "./PerfPanel";
import { summarize, type PerfSummary } from "./perf-stats";
import { SetRow, type SetRowState } from "./SetRow";
import { PERF_TOTAL_SETS, PERF_WORKOUT } from "./workout-data";

interface WorkoutPerfScreenProps {
  open: () => Promise<LocalDatabase>;
}

interface RowItem {
  rowKey: string;
  exerciseKey: string;
  exerciseName: string;
  setNumber: number;
}

type Loaded =
  { status: "loading" } | { status: "error" } | { status: "ready"; db: LocalDatabase };

// A SectionList conta cabeçalho e rodapé de cada seção como itens: montar tudo na abertura.
const ALL_LIST_ITEMS = PERF_TOTAL_SETS + 2 * PERF_WORKOUT.length;

const BULK_SET_COUNT = 500;

const rowKeyOf = (exerciseKey: string, setNumber: number) =>
  `${exerciseKey}:${setNumber}`;

function initialRows(): Record<string, SetRowState> {
  const rows: Record<string, SetRowState> = {};
  for (const exercise of PERF_WORKOUT) {
    for (const set of exercise.sets) {
      rows[rowKeyOf(exercise.key, set.setNumber)] = {
        load: String(set.loadKg),
        reps: String(set.reps),
        doneId: null,
        error: null,
      };
    }
  }
  return rows;
}

/** Converte os campos digitados; devolve a mensagem de erro quando algum valor é inválido. */
function parseSet(state: SetRowState): { loadKg: number; reps: number } | string {
  const loadKg = Number(state.load.replace(",", "."));
  const reps = Number(state.reps);
  if (
    state.load.trim() === "" ||
    !Number.isFinite(loadKg) ||
    loadKg < 0 ||
    loadKg > 1000
  ) {
    return "Informe a carga entre 0 e 1000 kg.";
  }
  if (!Number.isInteger(reps) || reps < 1 || reps > 100) {
    return "Informe as repetições entre 1 e 100.";
  }
  return { loadKg, reps };
}

/**
 * Tela de execução simulada do spike FT-6: 8 exercícios x 4 séries com valores preenchidos,
 * concluir grava a série no SQLite. Todas as 32 linhas são montadas na abertura, como uma
 * ficha cheia, para medir o pior caso de abertura e rolagem.
 */
export function WorkoutPerfScreen({ open }: WorkoutPerfScreenProps) {
  const theme = useTheme();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState(initialRows);
  const [pending, setPending] = useState<string | null>(null);
  // As linhas leem o estado atual por aqui, para o onToggle não mudar a cada série concluída
  // e o memo de SetRow evitar renderizar as 32 linhas a cada toque.
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const [tapSamples, setTapSamples] = useState<number[]>([]);
  const [bulkTotals, setBulkTotals] = useState<number[]>([]);
  const [lastBulkWrites, setLastBulkWrites] = useState<PerfSummary | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const tapRef = useRef<{ rowKey: string; startedAt: number } | null>(null);

  // O tempo do toque vai até o primeiro quadro depois de a linha aparecer concluída, e inclui
  // a gravação no SQLite.
  useEffect(() => {
    const tap = tapRef.current;
    if (!tap || !rows[tap.rowKey]?.doneId) return;
    tapRef.current = null;
    requestAnimationFrame(() => {
      const elapsed = performance.now() - tap.startedAt;
      setTapSamples((samples) => [...samples, elapsed]);
    });
  }, [rows]);

  useEffect(() => {
    let active = true;
    open().then(
      (db) => {
        if (active) setLoaded({ status: "ready", db });
      },
      () => {
        if (active) setLoaded({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [open, attempt]);

  const sections = useMemo(
    () =>
      PERF_WORKOUT.map((exercise) => ({
        key: exercise.key,
        title: exercise.name,
        data: exercise.sets.map<RowItem>((set) => ({
          rowKey: rowKeyOf(exercise.key, set.setNumber),
          exerciseKey: exercise.key,
          exerciseName: exercise.name,
          setNumber: set.setNumber,
        })),
      })),
    [],
  );
  const items = useMemo(
    () =>
      new Map(
        sections.flatMap((section) => section.data.map((item) => [item.rowKey, item])),
      ),
    [sections],
  );

  const onChange = useCallback(
    (rowKey: string, field: "load" | "reps", value: string) => {
      setRows((current) => {
        const row = current[rowKey];
        return row
          ? { ...current, [rowKey]: { ...row, [field]: value, error: null } }
          : current;
      });
    },
    [],
  );

  const db = loaded.status === "ready" ? loaded.db : null;

  const onToggle = useCallback(
    async (rowKey: string) => {
      const row = rowsRef.current[rowKey];
      const item = items.get(rowKey);
      if (!db || !row || !item) return;
      tapRef.current = row.doneId ? null : { rowKey, startedAt: performance.now() };
      setPending(rowKey);
      try {
        if (row.doneId) {
          await removePerfSet(db, row.doneId);
          setRows((current) => ({ ...current, [rowKey]: { ...row, doneId: null } }));
          return;
        }
        const parsed = parseSet(row);
        if (typeof parsed === "string") {
          tapRef.current = null;
          setRows((current) => ({ ...current, [rowKey]: { ...row, error: parsed } }));
          return;
        }
        const doneId = await recordPerfSet(db, {
          exerciseKey: item.exerciseKey,
          setNumber: item.setNumber,
          ...parsed,
        });
        setRows((current) => ({
          ...current,
          [rowKey]: { ...row, doneId, error: null },
        }));
      } finally {
        setPending(null);
      }
    },
    [db, items],
  );

  const onTogglePress = useCallback(
    (rowKey: string) => void onToggle(rowKey),
    [onToggle],
  );

  const onRunBulk = useCallback(async () => {
    if (!db) return;
    setBulkRunning(true);
    setBulkError(null);
    try {
      const result = await writeBulkPerfSets(db, BULK_SET_COUNT);
      setBulkTotals((totals) => [...totals, result.totalMs]);
      setLastBulkWrites(summarize(result.writesMs));
    } catch {
      setBulkError("A gravação em lote falhou. Tente de novo.");
    } finally {
      setBulkRunning(false);
    }
  }, [db]);

  const onReset = useCallback(() => {
    setTapSamples([]);
    setBulkTotals([]);
    setLastBulkWrites(null);
    setBulkError(null);
  }, []);

  if (loaded.status === "loading") return <LoadingState />;
  if (loaded.status === "error") {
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

  const done = Object.values(rows).filter((row) => row.doneId !== null).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.surface }}>
      <SectionList
        contentContainerStyle={{ padding: theme.spacing.lg }}
        initialNumToRender={ALL_LIST_ITEMS}
        keyExtractor={(item) => item.rowKey}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.xs, paddingBottom: theme.spacing.md }}>
            <Text variant="title">Treino A (spike de desempenho)</Text>
            <Text accessibilityLiveRegion="polite" tone="textMuted">
              {done} de {PERF_TOTAL_SETS} séries concluídas
            </Text>
            <PerfPanel
              bulkCount={BULK_SET_COUNT}
              bulkError={bulkError}
              bulkRunning={bulkRunning}
              bulkTotal={summarize(bulkTotals)}
              lastBulkWrites={lastBulkWrites}
              onReset={onReset}
              onRunBulk={() => void onRunBulk()}
              tap={summarize(tapSamples)}
            />
          </View>
        }
        renderItem={({ item }) => {
          const state = rows[item.rowKey];
          if (!state) return null;
          return (
            <SetRow
              busy={pending === item.rowKey}
              exerciseName={item.exerciseName}
              onChange={onChange}
              onToggle={onTogglePress}
              rowKey={item.rowKey}
              setNumber={item.setNumber}
              state={state}
            />
          );
        }}
        renderSectionHeader={({ section }) => (
          <Text
            accessibilityRole="header"
            style={{
              paddingTop: theme.spacing.lg,
              paddingBottom: theme.spacing.xs,
              backgroundColor: theme.colors.surface,
            }}
            variant="subtitle"
          >
            {section.title}
          </Text>
        )}
        sections={sections}
        stickySectionHeadersEnabled={false}
      />
    </SafeAreaView>
  );
}

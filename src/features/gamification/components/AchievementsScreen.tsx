import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { formatDayTime } from "@/lib/time";
import { useTheme } from "@/theme";
import {
  useBadges,
  useGamification,
  useWeeks,
  type Badge,
  type GamificationOverview,
} from "@/features/gamification/api/use-gamification";

const UNIT: Record<Badge["progress"]["unit"], string> = {
  SESSIONS: "treinos",
  WEEKS: "semanas",
  KG: "kg",
};

/** Data local AAAA-MM-DD como DD/MM, sem passar por new Date (o dia não muda de fuso). */
const dayMonth = (localDate: string) => {
  const [, month, day] = localDate.split("-");
  return `${day}/${month}`;
};

/**
 * Aba Conquistas (design: app-conquistas). Tudo vem da API: o app não conta dia, semana nem
 * sequência. Sem rede, mostra a última leitura com o horário dela.
 */
export function AchievementsScreen() {
  const theme = useTheme();
  const overview = useGamification();

  if (overview.isPending) return <LoadingState message="Carregando conquistas" />;
  if (overview.isError) {
    return (
      <ErrorState
        description="Não foi possível carregar as suas conquistas."
        onRetry={() => void overview.refetch()}
        traceId={overview.error instanceof ApiError ? overview.error.requestId : null}
      />
    );
  }
  const { value, fromCache, updatedAt } = overview.data;
  return (
    <Screen scroll>
      <Text variant="title">Conquistas</Text>
      {fromCache ? (
        <Notice
          message={`Sem conexão. Mostrando os dados atualizados em ${formatDayTime(updatedAt)}.`}
        />
      ) : null}
      <WeekProgress overview={value} />
      <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
        <Stat label="Sequência atual" value={`${value.currentStreak} sem.`} />
        <Stat label="Melhor sequência" value={`${value.bestStreak} sem.`} />
      </View>
      {value.nextGoal ? (
        <Text tone="textSecondary">{`Próxima meta: ${value.nextGoal.name} (${value.nextGoal.targetWeeks} semanas) · ${value.nextGoal.progressPercent}%`}</Text>
      ) : null}
      {value.streakAtRisk ? (
        <Notice message="Sua sequência está em risco: treine hoje para fechar a semana." />
      ) : null}
      <BadgesGrid />
      <WeeksHistory />
    </Screen>
  );
}

/** Progresso da semana: um segmento por dia da meta, preenchido pelos dias válidos. */
function WeekProgress({ overview }: { overview: GamificationOverview }) {
  const theme = useTheme();
  const week = overview.currentWeek;
  const goal = overview.weeklyGoalDays;
  const label = week.completed
    ? `Semana concluída: ${week.trainedDays} dias válidos`
    : `${week.trainedDays} de ${goal} dias válidos nesta semana`;
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: goal, now: Math.min(week.trainedDays, goal) }}
      accessible
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.lg,
        borderRadius: theme.radii.lg,
        backgroundColor: theme.colors.primarySoft,
      }}
    >
      <Text variant="label">{`Semana de ${dayMonth(week.weekStart)} a ${dayMonth(week.weekEnd)}`}</Text>
      <Text variant="subtitle">{label}</Text>
      <View style={{ flexDirection: "row", gap: theme.spacing.xs }}>
        {Array.from({ length: goal }, (_, index) => (
          <View
            key={index}
            style={{
              flex: 1,
              height: theme.spacing.sm,
              borderRadius: theme.radii.sm,
              backgroundColor:
                index < week.trainedDays ? theme.colors.primary : theme.colors.soft,
            }}
          />
        ))}
      </View>
      {!week.completed && week.remainingDays > 0 ? (
        <Text tone="textSecondary" variant="caption">
          {week.remainingDays === 1
            ? "Falta 1 treino"
            : `Faltam ${week.remainingDays} treinos`}
        </Text>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      style={{
        flex: 1,
        gap: theme.spacing.xs,
        padding: theme.spacing.md,
        borderRadius: theme.radii.md,
        backgroundColor: theme.colors.soft,
      }}
    >
      <Text tone="textSecondary" variant="caption">
        {label}
      </Text>
      <Text variant="subtitle">{value}</Text>
    </View>
  );
}

function BadgesGrid() {
  const theme = useTheme();
  const badges = useBadges();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="subtitle">Badges</Text>
      {badges.isPending ? <LoadingState message="Carregando badges" /> : null}
      {badges.isError ? (
        <ErrorState
          description="Não foi possível carregar os badges."
          onRetry={() => void badges.refetch()}
          traceId={badges.error instanceof ApiError ? badges.error.requestId : null}
        />
      ) : null}
      {badges.isSuccess && badges.data.value.length === 0 ? (
        <EmptyState description="Ainda não há badges cadastrados." title="Sem badges" />
      ) : null}
      {badges.isSuccess
        ? badges.data.value.map((badge) => <BadgeCard badge={badge} key={badge.key} />)
        : null}
    </View>
  );
}

function BadgeCard({ badge }: { badge: Badge }) {
  const theme = useTheme();
  const unlocked = badge.state === "UNLOCKED";
  const { current, target, unit, percent } = badge.progress;
  const status =
    unlocked && badge.unlockedAt
      ? `Conquistado em ${formatDayTime(badge.unlockedAt)}`
      : `${current} de ${target} ${UNIT[unit]}`;
  return (
    <View
      accessibilityLabel={`${badge.name}. ${badge.description} ${status}`}
      accessible
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.md,
        borderRadius: theme.radii.md,
        borderWidth: 1,
        borderColor: unlocked ? theme.colors.primary : theme.colors.border,
        backgroundColor: unlocked ? theme.colors.surface : theme.colors.soft,
      }}
    >
      <Text variant="label">{badge.name}</Text>
      {/* No bloqueado, a descrição é o critério para conquistar. */}
      <Text tone="textSecondary" variant="caption">
        {badge.description}
      </Text>
      {!unlocked ? (
        <View
          style={{
            height: theme.spacing.xs,
            borderRadius: theme.radii.sm,
            backgroundColor: theme.colors.border,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${percent}%`,
              height: "100%",
              backgroundColor: theme.colors.primary,
            }}
          />
        </View>
      ) : null}
      <Text tone={unlocked ? "primary" : "textSecondary"} variant="caption">
        {status}
      </Text>
    </View>
  );
}

function WeeksHistory() {
  const theme = useTheme();
  const weeks = useWeeks();
  const items = weeks.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="subtitle">Semanas</Text>
      {weeks.isPending ? <LoadingState message="Carregando semanas" /> : null}
      {weeks.isError ? (
        <Text tone="textSecondary">O histórico de semanas precisa de conexão.</Text>
      ) : null}
      {weeks.isSuccess && items.length === 0 ? (
        <EmptyState
          description="As semanas aparecem quando você finalizar treinos."
          title="Nenhuma semana ainda"
        />
      ) : null}
      {items.map((week) => (
        <View
          accessible
          key={week.weekStart}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            gap: theme.spacing.sm,
          }}
        >
          <Text>{`${dayMonth(week.weekStart)} a ${dayMonth(week.weekEnd)}`}</Text>
          <Text tone={week.completed ? "success" : "textSecondary"}>
            {`${week.trainedDays}/${week.goalDays} · ${week.completed ? "Concluída" : week.closed ? "Não concluída" : "Em andamento"}`}
          </Text>
        </View>
      ))}
      {weeks.hasNextPage ? (
        <Button
          label={weeks.isFetchingNextPage ? "Carregando…" : "Ver semanas anteriores"}
          loading={weeks.isFetchingNextPage}
          onPress={() => void weeks.fetchNextPage()}
          variant="secondary"
        />
      ) : null}
    </View>
  );
}

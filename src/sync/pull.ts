import { syncPullChanges, type SyncPullChanges200 } from "@/api/generated/fittrack";
import { applyPull, loadPullCursor, type LocalDatabase } from "@/db";
import { downloadActiveMesocycle } from "./workout-download";

export interface PullDeps {
  fetchPull: (cursor: string | null) => Promise<SyncPullChanges200>;
  /** A prescrição é do servidor: mudou, baixa a ficha de novo. */
  refreshMesocycle: () => Promise<unknown>;
  now: () => Date;
  database?: LocalDatabase;
}

const defaults: PullDeps = {
  fetchPull: (cursor) => syncPullChanges(cursor ? { cursor } : {}),
  refreshMesocycle: () => downloadActiveMesocycle(),
  now: () => new Date(),
};

export interface PullReport {
  pages: number;
  sessionsApplied: number;
  sessionsSkipped: number;
  mesocycleRefreshed: boolean;
  unreadNotifications: number | null;
}

/** Teto de páginas por rodada (cada uma tem até 100 mudanças); o resto vem na próxima. */
const MAX_PAGES = 10;

/**
 * Traz as mudanças do servidor desde o último cursor e aplica no aparelho. O cursor só avança
 * depois de aplicar a página: falhou no meio, a próxima rodada repete a mesma página.
 */
export async function pullChanges(
  overrides: Partial<PullDeps> = {},
): Promise<PullReport> {
  const deps = { ...defaults, ...overrides };
  const report: PullReport = {
    pages: 0,
    sessionsApplied: 0,
    sessionsSkipped: 0,
    mesocycleRefreshed: false,
    unreadNotifications: null,
  };
  let cursor = await loadPullCursor(deps.database);
  let mesocycleChanged = false;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data } = await deps.fetchPull(cursor);
    const result = await applyPull(
      data.sessionChanges,
      data.nextPullCursor,
      deps.now().toISOString(),
      deps.database,
    );
    report.pages += 1;
    report.sessionsApplied += result.applied;
    report.sessionsSkipped += result.skippedPending;
    report.unreadNotifications = data.unreadNotifications;
    mesocycleChanged ||= data.mesocycleChanged;
    cursor = data.nextPullCursor;
    if (!data.hasMore) break;
  }
  if (mesocycleChanged) {
    await deps.refreshMesocycle();
    report.mesocycleRefreshed = true;
  }
  return report;
}

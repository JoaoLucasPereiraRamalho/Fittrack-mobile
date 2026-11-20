import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { migrate } from "./migrate";
import {
  countPerfSets,
  PERF_MIGRATIONS,
  recordPerfSet,
  writeBulkPerfSets,
} from "./spike-perf";

async function openDb() {
  const db = new NodeSqliteDatabase();
  await migrate(db, PERF_MIGRATIONS);
  return db;
}

describe("writeBulkPerfSets", () => {
  it("mede cada gravação e o total com o relógio informado", async () => {
    const db = await openDb();
    let now = 0;
    const clock = () => (now += 1);

    const result = await writeBulkPerfSets(db, 3, clock);

    expect(result.writesMs).toEqual([1, 1, 1]);
    expect(result.totalMs).toBe(7);
  });

  it("apaga só as séries do lote ao terminar", async () => {
    const db = await openDb();
    await recordPerfSet(db, {
      exerciseKey: "bench",
      setNumber: 1,
      loadKg: 60,
      reps: 10,
    });

    await writeBulkPerfSets(db, 500);

    expect(await countPerfSets(db)).toBe(1);
  });
});

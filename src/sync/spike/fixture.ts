// Ids do cenário criado no fittrack-api por `npx tsx prisma/seed/spike-sync-fixture.ts`
// (branch spike/sync): aluno com ficha de 5 exercícios x 4 séries = 20 séries.
const id = (n: number) => `0193f000-0000-7000-8000-${n.toString().padStart(12, "0")}`;

export const SPIKE_FIXTURE = {
  studentId: id(2),
  prescribedSessionId: id(4),
  items: [0, 1, 2, 3, 4].map((i) => ({
    prescribedItemId: id(20 + i),
    exerciseId: id(10 + i),
  })),
  setsPerItem: 4,
} as const;

export const SPIKE_TOTAL_SETS = SPIKE_FIXTURE.items.length * SPIKE_FIXTURE.setsPerItem;

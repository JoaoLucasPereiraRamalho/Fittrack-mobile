export interface PerfSummary {
  count: number;
  meanMs: number;
  worstMs: number;
}

export function summarize(samples: readonly number[]): PerfSummary | null {
  if (samples.length === 0) return null;
  let total = 0;
  let worst = 0;
  for (const sample of samples) {
    total += sample;
    if (sample > worst) worst = sample;
  }
  return { count: samples.length, meanMs: total / samples.length, worstMs: worst };
}

export function formatMs(ms: number): string {
  return `${ms.toFixed(ms < 10 ? 2 : 1).replace(".", ",")} ms`;
}

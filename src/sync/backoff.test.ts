import { retryDelayMs } from "./backoff";

describe("retryDelayMs", () => {
  it("dobra a espera a cada tentativa até o teto de 60 s", () => {
    const max = (attempt: number) => retryDelayMs(attempt, () => 1);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(max)).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000,
    ]);
  });

  it("varia entre metade e o total da espera para espalhar os aparelhos", () => {
    expect(retryDelayMs(3, () => 0)).toBe(2_000);
    expect(retryDelayMs(3, () => 0.5)).toBe(3_000);
    expect(retryDelayMs(3, () => 1)).toBe(4_000);
  });
});

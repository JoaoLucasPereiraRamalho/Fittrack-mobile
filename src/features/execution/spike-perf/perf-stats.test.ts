import { formatMs, summarize } from "./perf-stats";

describe("summarize", () => {
  it("não resume uma lista vazia", () => {
    expect(summarize([])).toBeNull();
  });

  it("calcula média e pior caso", () => {
    expect(summarize([10, 30, 20])).toEqual({ count: 3, meanMs: 20, worstMs: 30 });
  });
});

describe("formatMs", () => {
  it("usa vírgula e mais casas abaixo de 10 ms", () => {
    expect(formatMs(3.14159)).toBe("3,14 ms");
    expect(formatMs(123.456)).toBe("123,5 ms");
  });
});

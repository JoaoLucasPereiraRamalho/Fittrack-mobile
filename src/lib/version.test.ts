import { isVersionBelow } from "./version";

describe("comparação de versão", () => {
  it.each([
    ["1.2.9", "1.3.0", true],
    ["1.3.0", "1.3.0", false],
    ["1.10.0", "1.9.9", false],
    ["0.9.0", "1.0.0", true],
    ["2.0.0", "1.99.99", false],
    ["dev", "1.0.0", false],
  ])("%s abaixo de %s: %s", (installed, minimum, below) => {
    expect(isVersionBelow(installed, minimum)).toBe(below);
  });
});

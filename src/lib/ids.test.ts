import { newId } from "@/lib/ids";

const uuidV7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("newId", () => {
  it("gera UUID v7", () => {
    expect(newId()).toMatch(uuidV7);
  });

  it("não repete em muitas gerações", () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => newId()));

    expect(ids.size).toBe(10_000);
  });

  it("ordena aproximadamente pelo instante de criação", () => {
    const now = jest.spyOn(Date, "now");
    const ids = [1_700_000_000_000, 1_700_000_000_005, 1_700_000_001_000].map((ms) => {
      now.mockReturnValue(ms);
      return newId();
    });

    expect([...ids].sort()).toEqual(ids);
  });
});

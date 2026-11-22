import { fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import {
  clearAnamnesisDraft,
  loadAnamnesisDraft,
  prepareDatabase,
  saveAnamnesisDraft,
} from "@/db";
import { EMPTY_FORM, toList, toNumber } from "@/features/profile/anamnesis-form";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

const saved = (overrides: Record<string, unknown> = {}) => ({
  objective: { goal: "Hipertrofia", desiredFrequencyPerWeek: 4 },
  experience: { level: null, yearsTraining: null },
  health: {
    conditions: ["Asma"],
    injuries: [],
    surgeries: [],
    medications: [],
    familyHistory: [],
    restrictions: [],
    currentPains: [],
  },
  lifestyle: {
    routine: null,
    sleepHours: null,
    waterLitersPerDay: null,
    supplements: [],
  },
  previousTraining: null,
  version: 1,
  updatedAt: "2026-11-21T12:00:00Z",
  updatedBy: { id: "u1", name: "Ana", role: "STUDENT" },
  painAlerts: [],
  ...overrides,
});

type Handler = (url: URL, init?: RequestInit) => Response | undefined;

function api(handle: Handler) {
  return jest.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = new URL(String(input));
    return Promise.resolve(
      handle(url, init) ?? jsonResponse(404, { error: { code: "NOT_FOUND" } }),
    );
  });
}

const bodyOf = (spy: jest.SpyInstance, method: string) => {
  const call = spy.mock.calls.find(
    ([, init]) => (init as RequestInit | undefined)?.method === method,
  );
  const body = (call?.[1] as RequestInit | undefined)?.body;
  return typeof body === "string"
    ? (JSON.parse(body) as Record<string, unknown>)
    : undefined;
};

beforeEach(async () => {
  // Como na abertura do app (DatabaseGate): as tabelas locais precisam existir.
  await prepareDatabase();
  appEnv.devBypassAuth = false;
  await clearAnamnesisDraft();
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
    { id: "u1", name: "Ana", role: "STUDENT" },
  );
});

afterEach(async () => {
  jest.spyOn(globalThis, "fetch").mockRestore();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

describe("anamnese", () => {
  it("primeira vez: preenche as etapas, exige o consentimento e salva", async () => {
    const spy = api((url, init) =>
      url.pathname.endsWith("/me/anamnesis")
        ? init?.method === "PUT"
          ? jsonResponse(200, { data: saved() })
          : jsonResponse(200, { data: null })
        : undefined,
    );
    await renderRouter("./app", { initialUrl: "/perfil/anamnese" });

    await fireEvent.changeText(
      await screen.findByLabelText("Objetivo principal"),
      "Hipertrofia",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Quantos dias por semana quer treinar"),
      "4",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    await fireEvent.changeText(
      await screen.findByLabelText("Condições de saúde"),
      "Asma\nRinite",
    );
    await fireEvent.changeText(screen.getByLabelText("Medicamentos em uso"), "Nenhum");
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Continuar" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByText("Autorize o uso dos dados de saúde para salvar."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("checkbox"));
    await fireEvent.press(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByText("Anamnese salva. Seu treinador já pode ver."),
    ).toBeOnTheScreen();
    expect(bodyOf(spy, "PUT")).toMatchObject({
      objective: { goal: "Hipertrofia", desiredFrequencyPerWeek: 4 },
      health: { conditions: ["Asma", "Rinite"], medications: [] },
      acceptedHealthDataTerms: true,
    });
    expect(await loadAnamnesisDraft()).toBeNull();
  });

  it("frequência fora de 1 a 7 não avança de etapa", async () => {
    api((url) =>
      url.pathname.endsWith("/me/anamnesis")
        ? jsonResponse(200, { data: null })
        : undefined,
    );
    await renderRouter("./app", { initialUrl: "/perfil/anamnese" });

    await fireEvent.changeText(
      await screen.findByLabelText("Quantos dias por semana quer treinar"),
      "9",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByText("Informe de 1 a 7 dias.")).toBeOnTheScreen();
    expect(screen.getByText("Etapa 1 de 4")).toBeOnTheScreen();
  });

  it("retoma o rascunho do aparelho na etapa em que parou", async () => {
    await saveAnamnesisDraft({
      step: 1,
      content: JSON.stringify({ ...EMPTY_FORM, conditions: "Hipertensão" }),
      updatedAt: "2026-11-21T10:00:00Z",
    });
    api((url) =>
      url.pathname.endsWith("/me/anamnesis")
        ? jsonResponse(200, { data: saved() })
        : undefined,
    );
    await renderRouter("./app", { initialUrl: "/perfil/anamnese" });

    expect(await screen.findByText("Etapa 2 de 4")).toBeOnTheScreen();
    expect(screen.getByLabelText("Condições de saúde").props.value).toBe("Hipertensão");
    expect(
      screen.getByText("Continuamos de onde você parou (rascunho no aparelho)."),
    ).toBeOnTheScreen();
  });

  it("erro 422 da API aparece no campo e volta para a etapa dele", async () => {
    api((url, init) =>
      url.pathname.endsWith("/me/anamnesis")
        ? init?.method === "PUT"
          ? jsonResponse(422, {
              error: {
                code: "VALIDATION_ERROR",
                message: "x",
                details: [
                  {
                    field: "objective.goal",
                    rule: "max",
                    message: "Texto longo demais.",
                  },
                ],
              },
            })
          : jsonResponse(200, { data: saved() })
        : undefined,
    );
    await renderRouter("./app", { initialUrl: "/perfil/anamnese" });

    for (let i = 0; i < 3; i++) {
      await fireEvent.press(await screen.findByRole("button", { name: "Continuar" }));
    }
    await fireEvent.press(await screen.findByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Texto longo demais.")).toBeOnTheScreen();
    expect(screen.getByText("Etapa 1 de 4")).toBeOnTheScreen();
  });
});

describe("medidas", () => {
  const measurement = (id: string, weightKg: number, day: number) => ({
    id,
    measuredAt: `2026-11-${String(day).padStart(2, "0")}T08:00:00Z`,
    weightKg,
    bodyFatPercent: null,
    waistCm: null,
    armCm: null,
    thighCm: null,
  });

  it("mostra o histórico com a variação e salva com vírgula decimal", async () => {
    const spy = api((url, init) => {
      if (!url.pathname.endsWith("/me/body-measurements")) return undefined;
      if (init?.method === "POST")
        return jsonResponse(201, { data: measurement("m3", 78.4, 21) });
      return jsonResponse(200, {
        data: [measurement("m2", 80, 14), measurement("m1", 81.6, 7)],
        page: { limit: 20, nextCursor: null, hasMore: false },
      });
    });
    await renderRouter("./app", { initialUrl: "/perfil/medidas" });

    expect(await screen.findByText("80 kg")).toBeOnTheScreen();
    expect(screen.getByText("−1,6 kg desde a anterior")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "78,4");
    await fireEvent.changeText(screen.getByLabelText("% gordura"), "14,8");
    await fireEvent.press(screen.getByRole("button", { name: "Salvar medida" }));

    expect(await screen.findByText("Medida salva.")).toBeOnTheScreen();
    expect(bodyOf(spy, "POST")).toMatchObject({ weightKg: 78.4, bodyFatPercent: 14.8 });
  });

  it("valida as faixas antes de enviar", async () => {
    const spy = api((url) =>
      url.pathname.endsWith("/me/body-measurements")
        ? jsonResponse(200, {
            data: [],
            page: { limit: 20, nextCursor: null, hasMore: false },
          })
        : undefined,
    );
    await renderRouter("./app", { initialUrl: "/perfil/medidas" });

    expect(await screen.findByText("Nenhuma medida ainda")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Salvar medida" }));
    expect(await screen.findByText("Informe o peso.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Peso (kg)"), "500");
    await fireEvent.press(screen.getByRole("button", { name: "Salvar medida" }));
    expect(await screen.findByText("Use um valor de 20 a 400.")).toBeOnTheScreen();
    expect(bodyOf(spy, "POST")).toBeUndefined();
  });
});

describe("conversões do formulário", () => {
  it("lista por linha ou ponto e vírgula; 'Nenhuma' vira vazio", () => {
    expect(toList("Asma; rinite\n\nNenhuma.")).toEqual(["Asma", "rinite"]);
  });

  it("número aceita vírgula; vazio é null; texto é NaN", () => {
    expect(toNumber("7,5")).toBe(7.5);
    expect(toNumber(" ")).toBeNull();
    expect(toNumber("abc")).toBeNaN();
  });
});

import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { clearServerSnapshots, prepareDatabase } from "@/db";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const V = "2026-11-01";
const originalBypass = appEnv.devBypassAuth;

function consents(overrides: Record<string, unknown> = {}) {
  return {
    termsOfUseVersion: V,
    privacyPolicyVersion: V,
    pending: [],
    consents: [
      {
        type: "TERMS_OF_USE",
        granted: true,
        version: V,
        grantedAt: "2026-11-02T13:00:00Z",
      },
      {
        type: "PRIVACY_POLICY",
        granted: true,
        version: V,
        grantedAt: "2026-11-02T13:00:00Z",
      },
      {
        type: "HEALTH_DATA",
        granted: true,
        version: V,
        grantedAt: "2026-11-03T13:00:00Z",
      },
      { type: "COMMUNICATION", granted: false, version: null, grantedAt: null },
    ],
    history: [],
    ...overrides,
  };
}

const page = { limit: 20, nextCursor: null, hasMore: false };
let state = consents();
let accessLog: unknown[] = [];
let deletion: unknown = null;

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  state = consents();
  accessLog = [];
  deletion = null;
  await prepareDatabase();
  await clearServerSnapshots();
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    if (url.pathname.endsWith("/me/consents") && method === "POST") {
      const body = JSON.parse(String(init?.body)) as { type: string };
      state = consents({
        pending: (state.pending as string[]).filter((type) => type !== body.type),
      });
      return jsonResponse(200, { data: state });
    }
    if (url.pathname.includes("/me/consents/") && method === "DELETE") {
      state = consents({
        consents: (state.consents as { type: string }[]).map((c) =>
          url.pathname.endsWith(c.type)
            ? { type: c.type, granted: false, version: null, grantedAt: null }
            : c,
        ),
      });
      return jsonResponse(200, { data: state });
    }
    if (url.pathname.endsWith("/me/consents"))
      return jsonResponse(200, { data: state });
    if (url.pathname.endsWith("/me/data-export") && method === "POST") {
      return jsonResponse(202, {
        data: {
          id: "e1",
          status: "PENDING",
          requestedAt: "2026-11-23T12:00:00Z",
          completedAt: null,
          expiresAt: null,
          downloadUrl: null,
          sizeBytes: null,
        },
      });
    }
    if (url.pathname.endsWith("/me/data-export"))
      return jsonResponse(200, { data: null });
    if (url.pathname.endsWith("/v1/me") && method === "DELETE") {
      return jsonResponse(202, {
        data: {
          requestedAt: "2026-11-23T12:00:00Z",
          scheduledFor: "2026-11-30T12:00:00Z",
        },
      });
    }
    if (url.pathname.endsWith("/me/deletion") && method === "DELETE") {
      deletion = null;
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith("/me/deletion"))
      return jsonResponse(200, { data: deletion });
    if (url.pathname.endsWith("/me/privacy/access-log")) {
      return jsonResponse(200, { data: accessLog, page });
    }
    return jsonResponse(200, { data: [], page });
  });
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
    { id: "u1", name: "Ana", role: "STUDENT" },
  );
});

afterEach(async () => {
  jest.restoreAllMocks();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

describe("reaceite dos documentos", () => {
  it("termos novos bloqueiam as abas até aceitar a versão lida", async () => {
    state = consents({ pending: ["TERMS_OF_USE"] });
    await renderRouter("./app", { initialUrl: "/inicio" });

    expect(
      await screen.findByRole("header", { name: "Atualizamos nossos documentos" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Ler termos de uso" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Aceitar e continuar" })).toBeDisabled();

    await fireEvent.press(
      screen.getByRole("checkbox", { name: "Li e aceito as versões novas." }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Aceitar e continuar" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("header", { name: "Atualizamos nossos documentos" }),
      ).not.toBeOnTheScreen(),
    );
    const post = jest
      .mocked(globalThis.fetch)
      .mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      type: "TERMS_OF_USE",
      version: V,
    });
  });

  it("texto deste build mais antigo que o vigente pede para atualizar o app", async () => {
    state = consents({ termsOfUseVersion: "2027-01-01", pending: ["TERMS_OF_USE"] });
    await renderRouter("./app", { initialUrl: "/inicio" });

    expect(
      await screen.findByText(/Atualize o app para ler o texto atual/),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("button", { name: "Aceitar e continuar" }),
    ).not.toBeOnTheScreen();
  });
});

describe("tela de privacidade", () => {
  it("mostra documentos, consentimentos e quem leu os dados de saúde", async () => {
    accessLog = [
      {
        id: "a1",
        readAt: "2026-11-20T15:00:00Z",
        reader: { id: "t1", name: "João Silva", role: "TRAINER" },
        resource: "ANAMNESIS",
      },
    ];
    await renderRouter("./app", { initialUrl: "/perfil/privacidade" });

    expect(
      await screen.findByRole("header", { name: "Privacidade" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Termos de uso" })).toBeOnTheScreen();
    expect(screen.getByRole("switch", { name: "Uso dos dados de saúde" })).toHaveProp(
      "value",
      true,
    );
    expect(await screen.findByText(/João Silva leu anamnese/)).toBeOnTheScreen();
  });

  it("sem leituras mostra o estado vazio", async () => {
    await renderRouter("./app", { initialUrl: "/perfil/privacidade" });
    expect(
      await screen.findByText("Ninguém leu seus dados de saúde ainda"),
    ).toBeOnTheScreen();
  });

  it("retirar o consentimento de saúde chama a API e desliga o controle", async () => {
    await renderRouter("./app", { initialUrl: "/perfil/privacidade" });
    const health = await screen.findByRole("switch", {
      name: "Uso dos dados de saúde",
    });

    await fireEvent(health, "valueChange", false);

    await waitFor(() =>
      expect(screen.getByRole("switch", { name: "Uso dos dados de saúde" })).toHaveProp(
        "value",
        false,
      ),
    );
    expect(
      jest
        .mocked(globalThis.fetch)
        .mock.calls.some(
          ([input, init]) =>
            init?.method === "DELETE" &&
            String(input).endsWith("/me/consents/HEALTH_DATA"),
        ),
    ).toBe(true);
  });

  it("erro ao carregar oferece tentar de novo", async () => {
    jest
      .mocked(globalThis.fetch)
      .mockImplementation(async () =>
        jsonResponse(404, { error: { code: "NOT_FOUND" } }),
      );
    await renderRouter("./app", { initialUrl: "/perfil/privacidade" });
    expect(await screen.findByRole("button", { name: /Tentar/ })).toBeOnTheScreen();
  });
});

describe("exportação e exclusão", () => {
  it("pede a exportação com a senha e mostra que está preparando", async () => {
    await renderRouter("./app", { initialUrl: "/perfil/privacidade" });
    await fireEvent.changeText(
      await screen.findByLabelText("Senha atual para exportar"),
      "Senha1234",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Pedir exportação" }));

    expect(await screen.findByText(/Preparando o arquivo/)).toBeOnTheScreen();
    const post = jest
      .mocked(globalThis.fetch)
      .mock.calls.find(
        ([input, init]) =>
          init?.method === "POST" && String(input).endsWith("/me/data-export"),
      );
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ password: "Senha1234" });
  });

  it("excluir pede senha e confirmação, encerra a sessão e vai ao login", async () => {
    const router = await renderRouter("./app", { initialUrl: "/perfil/privacidade" });
    const remove = await screen.findByRole("button", { name: "Excluir conta" });
    expect(remove).toBeDisabled();

    await fireEvent.changeText(
      screen.getByLabelText("Senha atual para excluir"),
      "Senha1234",
    );
    await fireEvent.press(
      screen.getByRole("checkbox", {
        name: "Entendo que a exclusão não pode ser desfeita depois do prazo.",
      }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Excluir conta" }));

    await waitFor(() => expect(router.getPathname()).toBe("/login"));
  });

  it("com exclusão agendada dá para desistir", async () => {
    deletion = {
      requestedAt: "2026-11-23T12:00:00Z",
      scheduledFor: "2026-11-30T12:00:00Z",
    };
    await renderRouter("./app", { initialUrl: "/perfil/privacidade" });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Desistir da exclusão" }),
    );
    expect(
      await screen.findByRole("button", { name: "Excluir conta" }),
    ).toBeOnTheScreen();
  });
});

describe("documentos públicos", () => {
  it("a política de privacidade abre sem sessão", async () => {
    await endSession();
    await renderRouter("./app", { initialUrl: "/politica-de-privacidade" });
    expect(
      await screen.findByRole("header", { name: "Política de privacidade" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Versão de 01/11/2026")).toBeOnTheScreen();
  });
});

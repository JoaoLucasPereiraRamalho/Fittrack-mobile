import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const INVITE_ID = "0192f5d4-8a1b-7c3d-9e4f-0a1b2c3d4e5f";
const originalBypass = appEnv.devBypassAuth;

const resolved = () =>
  jsonResponse(200, {
    data: {
      inviteId: INVITE_ID,
      trainer: {
        name: "Marina Duarte",
        cref: "012345-G/SP",
        specialties: ["Hipertrofia"],
      },
    },
  });

function inviteError(status: number, code: string) {
  return jsonResponse(status, { error: { code, message: "x" } });
}

function urlOf(call: Parameters<typeof fetch> | undefined): unknown {
  return call?.[0];
}

async function loginAsStudent() {
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "refresh-1" },
    { id: "u1", name: "Ana Souza", role: "STUDENT" },
  );
}

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  await endSession();
});

afterEach(() => {
  jest.spyOn(globalThis, "fetch").mockRestore();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

describe("convite pelo link", () => {
  it("mostra o treinador e leva quem não tem conta ao cadastro com o convite", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(resolved());
    const router = await renderRouter("./app", { initialUrl: "/convite/tok-123" });

    expect(
      await screen.findByRole("header", { name: "Marina Duarte convidou você" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("CREF 012345-G/SP · Hipertrofia")).toBeOnTheScreen();
    expect(urlOf(fetchSpy.mock.calls[0])).toBe(
      "http://localhost:3000/v1/invites/resolve?token=tok-123",
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Aceitar e criar conta" }),
    );

    await waitFor(() => expect(router.getPathname()).toBe("/cadastro"));
    expect(router.getSearchParams()).toMatchObject({ convite: "tok-123" });
  });

  it("cadastro pelo convite manda o token e a conta já nasce vinculada", async () => {
    const fetchSpy = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(201, { data: { userId: "u1", link: {} } }))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: {
            accessToken: fakeAccessToken("u1"),
            refreshToken: "refresh-1",
            user: { id: "u1", name: "Ana Souza", role: "STUDENT" },
          },
        }),
      );
    const router = await renderRouter("./app", {
      initialUrl: "/cadastro?convite=tok-123",
    });

    await fireEvent.changeText(
      await screen.findByLabelText("Nome completo"),
      "Ana Souza",
    );
    await fireEvent.changeText(screen.getByLabelText("E-mail"), "ana@exemplo.com");
    await fireEvent.changeText(screen.getByLabelText("Senha"), "senha1234");
    await fireEvent.press(screen.getByRole("checkbox"));
    await fireEvent.press(screen.getByRole("button", { name: "Criar conta" }));

    await waitFor(() => expect(router.getPathname()).toBe("/inicio"));
    const body = fetchSpy.mock.calls[0]?.[1]?.body;
    expect(typeof body === "string" && JSON.parse(body)).toMatchObject({
      inviteToken: "tok-123",
    });
  });

  it("aluno logado confirma e o vínculo é criado", async () => {
    await loginAsStudent();
    // Por caminho: com a sessão aberta, o app também sincroniza (pull) em segundo plano.
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/invites/resolve")) return Promise.resolve(resolved());
      if (url.endsWith("/invites/accept")) {
        return Promise.resolve(
          jsonResponse(201, {
            data: {
              id: "link-1",
              status: "ACTIVE",
              startedAt: "2026-11-21T12:00:00.000Z",
              trainer: {
                id: "t1",
                name: "Marina Duarte",
                cref: "012345-G/SP",
                specialties: [],
              },
            },
          }),
        );
      }
      return Promise.reject(new TypeError("offline"));
    });
    const router = await renderRouter("./app", { initialUrl: "/convite/tok-123" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Aceitar convite" }),
    );

    expect(
      await screen.findByRole("header", { name: "Vínculo confirmado" }),
    ).toBeOnTheScreen();
    const [url, init] =
      fetchSpy.mock.calls.find(([input]) =>
        String(input).endsWith("/invites/accept"),
      ) ?? [];
    expect(url).toBe("http://localhost:3000/v1/invites/accept");
    expect(init?.body).toBe(JSON.stringify({ inviteId: INVITE_ID }));
    expect(new Headers(init?.headers).get("Authorization")).toMatch(/^Bearer /);

    await fireEvent.press(screen.getByRole("button", { name: "Ir para o início" }));
    await waitFor(() => expect(router.getPathname()).toBe("/inicio"));
  });

  it("aluno já vinculado vê o motivo pelo código do erro", async () => {
    await loginAsStudent();
    jest.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/invites/resolve")) return Promise.resolve(resolved());
      if (url.endsWith("/invites/accept"))
        return Promise.resolve(inviteError(409, "ALREADY_LINKED"));
      return Promise.reject(new TypeError("offline"));
    });
    await renderRouter("./app", { initialUrl: "/convite/tok-123" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Aceitar convite" }),
    );

    expect(
      await screen.findByText(
        "Você já treina com um treinador. Para trocar, encerre o vínculo atual no perfil.",
      ),
    ).toBeOnTheScreen();
  });

  it("quem já tem conta entra e volta ao convite", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(resolved())
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: {
            accessToken: fakeAccessToken("u1"),
            refreshToken: "refresh-1",
            user: { id: "u1", name: "Ana Souza", role: "STUDENT" },
          },
        }),
      )
      .mockResolvedValueOnce(resolved());
    const router = await renderRouter("./app", { initialUrl: "/convite/tok-123" });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Já tenho conta" }),
    );
    await waitFor(() => expect(router.getPathname()).toBe("/login"));
    await fireEvent.changeText(
      await screen.findByLabelText("E-mail"),
      "ana@exemplo.com",
    );
    await fireEvent.changeText(screen.getByLabelText("Senha"), "senha1234");
    await fireEvent.press(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(router.getPathname()).toBe("/convite/tok-123"));
    expect(
      await screen.findByRole("button", { name: "Aceitar convite" }),
    ).toBeOnTheScreen();
  });

  it.each([
    [410, "INVITE_EXPIRED", "Convite expirado"],
    [410, "INVITE_REVOKED", "Convite cancelado"],
    [409, "INVITE_USED", "Convite já usado"],
    [404, "NOT_FOUND", "Convite não encontrado"],
  ])("convite inválido (%i %s) mostra %s", async (status, code, title) => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(inviteError(status, code));
    await renderRouter("./app", { initialUrl: "/convite/tok-123" });

    expect(await screen.findByRole("header", { name: title })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Voltar ao início" })).toBeOnTheScreen();
  });
});

describe("convite pelo código", () => {
  it("valida, consulta pelo código e mostra o treinador", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(resolved());
    await renderRouter("./app", { initialUrl: "/convite" });

    await fireEvent.press(await screen.findByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Informe o código do convite.")).toBeOnTheScreen();
    expect(fetchSpy).not.toHaveBeenCalled();

    await fireEvent.changeText(
      screen.getByLabelText("Código do convite"),
      " js-7k2qx9 ",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));

    expect(
      await screen.findByRole("header", { name: "Marina Duarte convidou você" }),
    ).toBeOnTheScreen();
    expect(urlOf(fetchSpy.mock.calls[0])).toBe(
      "http://localhost:3000/v1/invites/resolve?code=JS-7K2QX9",
    );
  });
});

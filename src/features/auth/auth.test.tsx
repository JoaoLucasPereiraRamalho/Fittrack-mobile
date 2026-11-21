import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { renderRouter } from "expo-router/testing-library";
import { endSession, getSessionState } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

afterEach(() => {
  jest.spyOn(globalThis, "fetch").mockRestore();
});

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

function loginResponse(role: "TRAINER" | "STUDENT" = "STUDENT") {
  return jsonResponse(200, {
    data: {
      accessToken: fakeAccessToken("u1", role),
      refreshToken: "refresh-1",
      user: { id: "u1", name: "Ana Souza", role },
    },
  });
}

function bodyOf(call: Parameters<typeof fetch> | undefined): unknown {
  const body = call?.[1]?.body;
  return typeof body === "string" ? JSON.parse(body) : undefined;
}

describe("login do aluno", () => {
  it("valida os campos antes de chamar a API", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch");
    await renderRouter("./app", { initialUrl: "/login" });

    await fireEvent.press(await screen.findByRole("button", { name: "Entrar" }));

    expect(await screen.findByText("Informe um e-mail válido.")).toBeOnTheScreen();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("entra, guarda o refresh no armazenamento seguro e abre o início", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(loginResponse());
    const router = await renderRouter("./app", { initialUrl: "/login" });

    await fireEvent.changeText(
      await screen.findByLabelText("E-mail"),
      "ana@exemplo.com",
    );
    await fireEvent.changeText(screen.getByLabelText("Senha"), "senha1234");
    await fireEvent.press(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(router.getPathname()).toBe("/inicio"));
    expect(bodyOf(fetchSpy.mock.calls[0])).toEqual({
      email: "ana@exemplo.com",
      password: "senha1234",
    });
    expect(await SecureStore.getItemAsync("auth.refreshToken")).toBe("refresh-1");
    expect(getSessionState().user?.name).toBe("Ana Souza");
  });

  it("mostra credenciais inválidas pelo código do erro", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(401, {
        error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials." },
      }),
    );
    await renderRouter("./app", { initialUrl: "/login" });

    await fireEvent.changeText(
      await screen.findByLabelText("E-mail"),
      "ana@exemplo.com",
    );
    await fireEvent.changeText(screen.getByLabelText("Senha"), "errada123");
    await fireEvent.press(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByText("E-mail ou senha incorretos.")).toBeOnTheScreen();
    expect(getSessionState().status).toBe("anonymous");
  });

  it("recusa conta de treinador no app e encerra a sessão emitida", async () => {
    const fetchSpy = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(loginResponse("TRAINER"))
      .mockResolvedValueOnce(jsonResponse(204));
    await renderRouter("./app", { initialUrl: "/login" });

    await fireEvent.changeText(
      await screen.findByLabelText("E-mail"),
      "joao@exemplo.com",
    );
    await fireEvent.changeText(screen.getByLabelText("Senha"), "senha1234");
    await fireEvent.press(screen.getByRole("button", { name: "Entrar" }));

    expect(
      await screen.findByText("O app é para alunos. Treinadores usam o painel web."),
    ).toBeOnTheScreen();
    expect(fetchSpy.mock.calls[1]?.[0]).toBe("http://localhost:3000/v1/auth/logout");
    expect(await SecureStore.getItemAsync("auth.refreshToken")).toBeNull();
  });
});

describe("cadastro do aluno", () => {
  async function fillForm() {
    await fireEvent.changeText(
      await screen.findByLabelText("Nome completo"),
      "Ana Souza",
    );
    await fireEvent.changeText(screen.getByLabelText("E-mail"), "ana@exemplo.com");
    await fireEvent.changeText(screen.getByLabelText("Senha"), "senha1234");
  }

  it("mostra o fuso detectado e exige o aceite dos termos", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch");
    await renderRouter("./app", { initialUrl: "/cadastro" });

    expect(await screen.findByText("Sao Paulo")).toBeOnTheScreen();
    await fillForm();
    await fireEvent.press(screen.getByRole("button", { name: "Criar conta" }));

    expect(
      await screen.findByText("Aceite os termos para continuar."),
    ).toBeOnTheScreen();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("cadastra com fuso e consentimento e entra direto", async () => {
    const fetchSpy = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(201, { data: { userId: "u1", link: null } }))
      .mockResolvedValueOnce(loginResponse());
    const router = await renderRouter("./app", { initialUrl: "/cadastro" });

    await fillForm();
    await fireEvent.press(screen.getByRole("radio", { name: "Libras" }));
    await fireEvent.press(screen.getByRole("checkbox"));
    await fireEvent.press(screen.getByRole("button", { name: "Criar conta" }));

    await waitFor(() => expect(router.getPathname()).toBe("/inicio"));
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "http://localhost:3000/v1/auth/register/student",
    );
    expect(bodyOf(fetchSpy.mock.calls[0])).toEqual({
      name: "Ana Souza",
      email: "ana@exemplo.com",
      password: "senha1234",
      loadUnit: "LBS",
      timezone: "America/Sao_Paulo",
      acceptedTerms: true,
    });
  });

  it("mostra o 422 ao lado do campo", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(422, {
        error: {
          code: "VALIDATION_ERROR",
          message: "Validation failed.",
          details: [{ field: "email", rule: "email", message: "Invalid email." }],
        },
      }),
    );
    await renderRouter("./app", { initialUrl: "/cadastro" });

    await fillForm();
    await fireEvent.press(screen.getByRole("checkbox"));
    await fireEvent.press(screen.getByRole("button", { name: "Criar conta" }));

    expect(await screen.findByText("Revise os campos destacados.")).toBeOnTheScreen();
    expect(screen.getByText("Invalid email.")).toBeOnTheScreen();
  });
});

describe("recuperar senha", () => {
  it("mostra a mesma confirmação exista ou não a conta", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(204));
    await renderRouter("./app", { initialUrl: "/esqueci-senha" });

    await fireEvent.changeText(
      await screen.findByLabelText("E-mail"),
      "ana@exemplo.com",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Enviar link" }));

    expect(
      await screen.findByText(
        "Se houver uma conta com este e-mail, o link chega em alguns minutos.",
      ),
    ).toBeOnTheScreen();
  });
});

describe("sair", () => {
  it("encerra no servidor, apaga o refresh e volta ao login", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(loginResponse())
      .mockResolvedValueOnce(jsonResponse(204));
    const router = await renderRouter("./app", { initialUrl: "/login" });
    await fireEvent.changeText(
      await screen.findByLabelText("E-mail"),
      "ana@exemplo.com",
    );
    await fireEvent.changeText(screen.getByLabelText("Senha"), "senha1234");
    await fireEvent.press(screen.getByRole("button", { name: "Entrar" }));
    await waitFor(() => expect(router.getPathname()).toBe("/inicio"));

    await fireEvent.press(screen.getByRole("button", { name: "Perfil" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Sair" }));

    await waitFor(() => expect(router.getPathname()).toBe("/login"));
    expect(await SecureStore.getItemAsync("auth.refreshToken")).toBeNull();
  });
});

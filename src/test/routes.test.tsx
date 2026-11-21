import { renderRouter, screen } from "expo-router/testing-library";
import { appEnv } from "@/core/env";

const originalBypass = appEnv.devBypassAuth;

afterEach(() => {
  appEnv.devBypassAuth = originalBypass;
});

describe("navegação", () => {
  it("entra nas abas quando o bypass de desenvolvimento está ativo", async () => {
    appEnv.devBypassAuth = true;
    const router = await renderRouter("./app", { initialUrl: "/" });

    expect(router.getPathname()).toBe("/inicio");
    expect(await screen.findByRole("header", { name: "Início" })).toBeOnTheScreen();
  });

  it("redireciona para o login sem sessão e sem bypass", async () => {
    appEnv.devBypassAuth = false;
    const router = await renderRouter("./app", { initialUrl: "/treinos" });

    expect(router.getPathname()).toBe("/login");
    expect(
      await screen.findByRole("header", { name: "Bem-vindo de volta" }),
    ).toBeOnTheScreen();
  });

  it("mostra as cinco abas na ordem definida", async () => {
    appEnv.devBypassAuth = true;
    await renderRouter("./app", { initialUrl: "/inicio" });

    const labels = ["Início", "Treinos", "Evolução", "Conquistas", "Perfil"];
    const tabs = screen
      .getAllByRole("button")
      .filter((element) => labels.includes(element.props.accessibilityLabel));
    expect(tabs.map((tab) => tab.props.accessibilityLabel)).toEqual(labels);
  });

  it("abre o convite pelo link com o token", async () => {
    appEnv.devBypassAuth = false;
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "INVITE_EXPIRED" } }), {
        status: 410,
      }),
    );
    const router = await renderRouter("./app", { initialUrl: "/convite/abc123" });

    expect(router.getPathname()).toBe("/convite/abc123");
    expect(
      await screen.findByRole("header", { name: "Convite expirado" }),
    ).toBeOnTheScreen();
    expect(fetchSpy.mock.calls[0]?.[0]).toContain("/invites/resolve?token=abc123");
    fetchSpy.mockRestore();
  });

  it("mostra a tela de não encontrado", async () => {
    await renderRouter("./app", { initialUrl: "/endereco-inexistente" });

    expect(
      await screen.findByRole("header", { name: "Página não encontrada" }),
    ).toBeOnTheScreen();
  });
});

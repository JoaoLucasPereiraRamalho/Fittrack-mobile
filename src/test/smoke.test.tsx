import { screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";
import { appEnv } from "@/core/env";
import { useCanAccessApp } from "@/core/session";
import { renderWithProviders } from "@/test/renderWithProviders";

function AccessProbe() {
  return <Text>{useCanAccessApp() ? "liberado" : "bloqueado"}</Text>;
}

describe("fumaça do aplicativo", () => {
  const originalBypass = appEnv.devBypassAuth;

  afterEach(() => {
    appEnv.devBypassAuth = originalBypass;
  });

  it("monta a árvore de rotas com bypass e abre na aba Início", async () => {
    appEnv.devBypassAuth = true;
    await renderRouter("./app", { initialUrl: "/" });

    expect(await screen.findByRole("header", { name: "Início" })).toBeOnTheScreen();
  });

  it("os provedores expõem a sessão desconhecida por padrão", async () => {
    appEnv.devBypassAuth = false;
    await renderWithProviders(<AccessProbe />);

    expect(screen.getByText("bloqueado")).toBeOnTheScreen();
  });
});

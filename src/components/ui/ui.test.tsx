import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, Text as NativeText } from "react-native";
import { Button, Notice, Screen, Spinner, Text, TextField } from "@/components/ui";

describe("componentes base", () => {
  it("Text de título é anunciado como cabeçalho", async () => {
    await render(<Text variant="title">Treinos</Text>);

    expect(screen.getByRole("header", { name: "Treinos" })).toBeOnTheScreen();
  });

  it("Button dispara a ação e expõe o rótulo", async () => {
    const onPress = jest.fn();
    await render(<Button label="Concluir série" onPress={onPress} />);

    await fireEvent.press(screen.getByRole("button", { name: "Concluir série" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("Button carregando fica ocupado e não dispara a ação", async () => {
    const onPress = jest.fn();
    await render(<Button label="Salvar" loading onPress={onPress} />);

    const button = screen.getByRole("button", { name: "Salvar" });
    await fireEvent.press(button);

    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    expect(button).toBeBusy();
  });

  it("TextField associa rótulo e mensagem de erro", async () => {
    await render(<TextField error="Informe o e-mail." label="E-mail" />);

    expect(screen.getByLabelText("E-mail").props.accessibilityHint).toBe(
      "Informe o e-mail.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Informe o e-mail.");
  });

  it("Spinner tem rótulo para leitores de tela", async () => {
    await render(<Spinner />);

    expect(screen.getByLabelText("Carregando")).toBeOnTheScreen();
  });

  it("Screen renderiza o conteúdo com e sem rolagem", async () => {
    const { rerender } = await render(
      <Screen>
        <NativeText>Conteúdo</NativeText>
      </Screen>,
    );
    expect(screen.getByText("Conteúdo")).toBeOnTheScreen();

    await rerender(
      <Screen scroll>
        <NativeText>Conteúdo rolável</NativeText>
      </Screen>,
    );
    expect(screen.getByText("Conteúdo rolável")).toBeOnTheScreen();
  });

  it("aviso de sucesso ou erro é lido pelo VoiceOver no iOS; informativo não", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    try {
      const { rerender } = await render(
        <Notice message="Série 1 registrada." tone="success" />,
      );
      await rerender(<Notice message="Sem conexão." tone="info" />);
      await rerender(<Notice message="Não foi possível salvar." tone="error" />);
      expect(announce.mock.calls).toEqual([
        ["Série 1 registrada."],
        ["Não foi possível salvar."],
      ]);
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: os });
    }
  });
});

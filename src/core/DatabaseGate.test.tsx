import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { DatabaseGate } from "@/core/DatabaseGate";

describe("DatabaseGate", () => {
  it("mostra o carregamento e depois o conteúdo", async () => {
    let finish: () => void = () => undefined;
    const prepare = () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      });

    await render(
      <DatabaseGate prepare={prepare}>
        <Text>Aplicativo</Text>
      </DatabaseGate>,
    );
    expect(screen.getByLabelText("Preparando o aplicativo…")).toBeOnTheScreen();

    finish();

    expect(await screen.findByText("Aplicativo")).toBeOnTheScreen();
  });

  it("mostra erro e tenta de novo", async () => {
    const prepare = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error("falhou"))
      .mockResolvedValueOnce(undefined);

    await render(
      <DatabaseGate prepare={prepare}>
        <Text>Aplicativo</Text>
      </DatabaseGate>,
    );

    await fireEvent.press(
      await screen.findByRole("button", { name: "Tentar de novo" }),
    );

    expect(await screen.findByText("Aplicativo")).toBeOnTheScreen();
    expect(prepare).toHaveBeenCalledTimes(2);
  });
});

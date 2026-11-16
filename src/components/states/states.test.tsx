import { fireEvent, render, screen } from "@testing-library/react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";

describe("estados de tela", () => {
  it("EmptyState mostra título e descrição", async () => {
    await render(<EmptyState description="Nada por aqui." title="Sem treinos" />);

    expect(screen.getByRole("header", { name: "Sem treinos" })).toBeOnTheScreen();
    expect(screen.getByText("Nada por aqui.")).toBeOnTheScreen();
  });

  it("LoadingState anuncia o carregamento", async () => {
    await render(<LoadingState />);

    expect(screen.getByLabelText("Carregando…")).toBeOnTheScreen();
  });

  it("ErrorState oferece tentar de novo e mostra o traceId", async () => {
    const onRetry = jest.fn();
    await render(<ErrorState onRetry={onRetry} traceId="trace-123" />);

    await fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Código para suporte: trace-123")).toBeOnTheScreen();
  });
});

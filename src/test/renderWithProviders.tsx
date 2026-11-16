import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { AppProviders } from "@/core/providers";

export function renderWithProviders(ui: ReactElement) {
  return render(<AppProviders>{ui}</AppProviders>);
}

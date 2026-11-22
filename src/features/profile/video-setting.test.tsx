import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { getVideoOnCellular } from "@/db";
import { fakeAccessToken } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  jest.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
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

describe("vídeos pelos dados móveis", () => {
  it("começa desligado e liga pelo Perfil, guardando no aparelho", async () => {
    await renderRouter("./app", { initialUrl: "/perfil" });

    const toggle = await screen.findByRole("switch", {
      name: "Vídeos pelos dados móveis",
    });
    await waitFor(() => expect(toggle).not.toBeDisabled());
    expect(toggle.props.value).toBe(false);

    await fireEvent(toggle, "valueChange", true);

    await waitFor(() =>
      expect(
        screen.getByRole("switch", { name: "Vídeos pelos dados móveis" }).props.value,
      ).toBe(true),
    );
    expect(await getVideoOnCellular()).toBe(true);
  });
});

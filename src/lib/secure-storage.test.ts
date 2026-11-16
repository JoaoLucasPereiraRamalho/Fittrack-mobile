import * as SecureStore from "expo-secure-store";
import { SecureStorageError, secureStorage } from "@/lib/secure-storage";

jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const mocked = jest.mocked(SecureStore);

describe("armazenamento seguro", () => {
  it("lê, grava e remove com a mesma política de acesso", async () => {
    mocked.getItemAsync.mockResolvedValue("valor");

    await secureStorage.set("auth.refreshToken", "valor");
    await expect(secureStorage.get("auth.refreshToken")).resolves.toBe("valor");
    await secureStorage.remove("auth.refreshToken");

    const options = { keychainAccessible: 1 };
    expect(mocked.setItemAsync).toHaveBeenCalledWith(
      "auth.refreshToken",
      "valor",
      options,
    );
    expect(mocked.getItemAsync).toHaveBeenCalledWith("auth.refreshToken", options);
    expect(mocked.deleteItemAsync).toHaveBeenCalledWith("auth.refreshToken", options);
  });

  it("encapsula falhas do módulo nativo", async () => {
    mocked.getItemAsync.mockRejectedValue(new Error("keystore indisponível"));

    await expect(secureStorage.get("auth.refreshToken")).rejects.toBeInstanceOf(
      SecureStorageError,
    );
  });
});

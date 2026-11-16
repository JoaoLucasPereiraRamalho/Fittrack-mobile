import * as SecureStore from "expo-secure-store";

export type SecureStorageKey = "auth.refreshToken";

export class SecureStorageError extends Error {
  constructor(operation: "get" | "set" | "remove", cause: unknown) {
    super(`Falha ao acessar o armazenamento seguro (${operation}).`);
    this.name = "SecureStorageError";
    this.cause = cause;
  }
}

// Disponível após o primeiro desbloqueio para permitir a sincronização em segundo plano.
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const secureStorage = {
  async get(key: SecureStorageKey): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(key, options);
    } catch (cause) {
      throw new SecureStorageError("get", cause);
    }
  },

  async set(key: SecureStorageKey, value: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(key, value, options);
    } catch (cause) {
      throw new SecureStorageError("set", cause);
    }
  },

  async remove(key: SecureStorageKey): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(key, options);
    } catch (cause) {
      throw new SecureStorageError("remove", cause);
    }
  },
};

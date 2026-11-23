import {
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from "expo-notifications";
import { Platform } from "react-native";
import { devicesRegister, devicesRemove } from "@/api/generated/fittrack";
import { loadPushDeviceId, savePushDeviceId } from "@/db";

export type PushStatus =
  "unavailable" | "denied" | "undetermined" | "registered" | "failed";

/** Do build, entregue pela rota (o projeto no EAS e a versão do app). */
export interface PushConfig {
  projectId: string | undefined;
  appVersion: string;
}

/** Canal do Android para as notificações do app (precisa existir antes do token). */
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await setNotificationChannelAsync("default", {
    name: "Notificações",
    importance: AndroidImportance.HIGH,
  });
}

/** Situação atual da permissão, sem perguntar nada ao usuário. */
export async function pushPermission(): Promise<"granted" | "denied" | "undetermined"> {
  const { status } = await getPermissionsAsync();
  return status === "granted"
    ? "granted"
    : status === "denied"
      ? "denied"
      : "undetermined";
}

/**
 * Registra este aparelho para push. Com `ask`, pede a permissão (só em resposta a um gesto do
 * aluno, nunca na primeira abertura); sem `ask`, só registra se ela já foi dada. O token vai para
 * a API e o id do aparelho fica no SQLite para remover ao sair.
 */
export async function registerForPush(
  config: PushConfig,
  options: { ask: boolean },
): Promise<PushStatus> {
  if (!config.projectId) return "unavailable";
  let permission = await pushPermission();
  if (permission === "undetermined" && options.ask) {
    const { status } = await requestPermissionsAsync();
    permission =
      status === "granted"
        ? "granted"
        : status === "denied"
          ? "denied"
          : "undetermined";
  }
  if (permission !== "granted") return permission;
  try {
    await ensureChannel();
    const { data: pushToken } = await getExpoPushTokenAsync({
      projectId: config.projectId,
    });
    const { data: device } = await devicesRegister({
      pushToken,
      platform: Platform.OS === "ios" ? "IOS" : "ANDROID",
      appVersion: config.appVersion,
    });
    await savePushDeviceId(device.id, new Date().toISOString());
    return "registered";
  } catch {
    return "failed";
  }
}

/** Ao sair da conta: o aparelho para de receber as pushes de quem saiu. */
export async function unregisterFromPush(): Promise<void> {
  const id = await loadPushDeviceId();
  if (!id) return;
  await devicesRemove(id).catch(() => undefined);
  await savePushDeviceId(null, new Date().toISOString());
}

import type {
  AbstractPowerSyncDatabase,
  PowerSyncBackendConnector,
  PowerSyncCredentials,
} from "@powersync/react-native";
import { apiRequest } from "@/api/http";
import { pushMutations } from "@/api/sync";
import { appEnv } from "@/core/env";
import { SPIKE_FIXTURE } from "../spike/fixture";
import { uploadNextTransaction, type UploadOutcome } from "./upload";

const studentHeader = { "X-Student-Id": SPIKE_FIXTURE.studentId };

/**
 * Conector do spike: o token vem da API (JWT assinado por ela, conferido pelo serviço PowerSync no
 * JWKS) e as escritas sobem pelo mesmo /sync/push da fila própria.
 */
export class SpikeConnector implements PowerSyncBackendConnector {
  constructor(
    private readonly deviceId: string,
    private readonly onUpload: (outcome: UploadOutcome) => void = () => undefined,
  ) {}

  async fetchCredentials(): Promise<PowerSyncCredentials> {
    if (!appEnv.powersyncUrl)
      throw new Error("EXPO_PUBLIC_POWERSYNC_URL não configurada.");
    // TODO(contrato): endpoint só da branch spike/sync.
    const { data } = await apiRequest<{ token: string; expiresAt: string }>(
      "spike/powersync/token",
      { headers: studentHeader },
    );
    return {
      endpoint: appEnv.powersyncUrl,
      token: data.token,
      expiresAt: new Date(data.expiresAt),
    };
  }

  async uploadData(database: AbstractPowerSyncDatabase): Promise<void> {
    const outcome = await uploadNextTransaction(database, (request) =>
      pushMutations({ deviceId: this.deviceId, ...request }, studentHeader),
    );
    if (outcome) this.onUpload(outcome);
  }
}

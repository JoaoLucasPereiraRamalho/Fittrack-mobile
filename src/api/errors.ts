export type FieldErrors = Record<string, string[]>;

export interface ApiErrorDetail {
  field?: string;
  rule?: string;
  message?: string;
  [key: string]: unknown;
}

interface ApiErrorInit {
  status: number;
  code: string;
  message: string;
  details?: ApiErrorDetail[];
  traceId?: string | null;
  requestId?: string | null;
  retryAfterSeconds?: number | null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];
  readonly traceId: string | null;
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.details = init.details ?? [];
    this.traceId = init.traceId ?? null;
    this.requestId = init.requestId ?? null;
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
  }

  static fromResponse(
    status: number,
    payload: unknown,
    requestId: string | null = null,
    retryAfter: string | null = null,
  ): ApiError {
    // O envelope de erro é o mesmo em todas as rotas; o cliente gerado só tipa as respostas 2xx.
    const body = isRecord(payload) && isRecord(payload.error) ? payload.error : null;

    return new ApiError({
      status,
      code: getString(body?.code) ?? "UNKNOWN_API_ERROR",
      message: getString(body?.message) ?? "Não foi possível concluir a solicitação.",
      details: Array.isArray(body?.details) ? body.details.filter(isRecord) : [],
      traceId: getString(body?.traceId) ?? requestId,
      requestId,
      retryAfterSeconds: parseRetryAfter(retryAfter),
    });
  }

  static invalidResponse(status: number, requestId: string | null = null): ApiError {
    return new ApiError({
      status,
      code: "INVALID_API_RESPONSE",
      message: "A API retornou uma resposta fora do formato esperado.",
      requestId,
      traceId: requestId,
    });
  }

  static network(cause: unknown, requestId: string | null = null): ApiError {
    const error = new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Sem conexão com o servidor.",
      requestId,
      traceId: requestId,
    });
    error.cause = cause;
    return error;
  }

  get isUpdateRequired(): boolean {
    return this.status === 426;
  }

  get minAppVersion(): string | null {
    return getString(this.details[0]?.minVersion);
  }

  get updateUrl(): string | null {
    return getString(this.details[0]?.updateUrl);
  }

  getFieldErrors(): FieldErrors {
    if (this.status !== 422) {
      return {};
    }

    const errors: FieldErrors = {};
    for (const detail of this.details) {
      const field = getString(detail.field);
      const message = getString(detail.message);
      if (field && message) {
        (errors[field] ??= []).push(message);
      }
    }
    return errors;
  }
}

function parseRetryAfter(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

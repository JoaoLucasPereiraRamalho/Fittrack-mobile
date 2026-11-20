import { appEnv } from "@/core/env";
import { reportError } from "@/lib/error-tracking";
import { newId } from "@/lib/ids";
import { ApiError } from "./errors";
import { emitUpdateRequired } from "./update-required";

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  accessToken?: string;
  refreshSession?: () => Promise<string | null>;
}

// TODO(contrato): trocar pelo tipo de página do cliente gerado a partir do OpenAPI.
export interface ApiPage {
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ApiResponse<T> {
  data: T;
  page: ApiPage | null;
  requestId: string | null;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const {
    accessToken,
    refreshSession: _refreshSession,
    body,
    headers,
    ...requestOptions
  } = options;
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");
  requestHeaders.set("Accept-Language", "pt-BR");
  requestHeaders.set("X-Client", "mobile");
  requestHeaders.set("X-App-Version", appEnv.appVersion);
  // Gerado aqui para que até uma falha sem resposta tenha o id que a API usaria no log.
  const sentRequestId = newId();
  requestHeaders.set("X-Request-Id", sentRequestId);

  if (body !== undefined) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (accessToken) {
    requestHeaders.set("Authorization", `Bearer ${accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`${appEnv.apiUrl}/${path.replace(/^\/+/, "")}`, {
      ...requestOptions,
      method: requestOptions.method ?? (body === undefined ? "GET" : "POST"),
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (cause) {
    throw ApiError.network(cause, sentRequestId);
  }

  const requestId = response.headers.get("X-Request-Id") ?? sentRequestId;

  if (response.status === 204) {
    return { data: undefined as T, page: null, requestId };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw reported(
        ApiError.fromResponse(
          response.status,
          null,
          requestId,
          response.headers.get("Retry-After"),
        ),
      );
    }
    throw reported(ApiError.invalidResponse(response.status, requestId));
  }

  if (!response.ok) {
    const apiError = ApiError.fromResponse(
      response.status,
      payload,
      requestId,
      response.headers.get("Retry-After"),
    );
    if (apiError.isUpdateRequired) {
      emitUpdateRequired({ minAppVersion: apiError.minAppVersion });
    }
    if (apiError.status === 401) {
      // TODO(auth): renovar a sessão uma vez e repetir a requisição no FT-14.
      void _refreshSession;
    }
    throw reported(apiError);
  }

  if (!isRecord(payload) || !("data" in payload)) {
    throw reported(ApiError.invalidResponse(response.status, requestId));
  }

  return {
    data: payload.data as T,
    page: isPage(payload.page) ? payload.page : null,
    requestId,
  };
}

/**
 * Falha do servidor (5xx) ou resposta fora do contrato vai para o serviço de erros com o
 * requestId. 4xx e falta de rede são situações esperadas e ficam só na tela.
 */
function reported(error: ApiError): ApiError {
  if (error.status >= 500 || error.code === "INVALID_API_RESPONSE") {
    reportError(error, {
      requestId: error.requestId,
      status: error.status,
      code: error.code,
    });
  }
  return error;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPage(value: unknown): value is ApiPage {
  return isRecord(value) && typeof value.hasMore === "boolean";
}

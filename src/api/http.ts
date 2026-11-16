import { appEnv } from "@/core/env";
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
    throw ApiError.network(cause);
  }

  const requestId = response.headers.get("X-Request-Id");

  if (response.status === 204) {
    return { data: undefined as T, page: null, requestId };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw ApiError.fromResponse(
        response.status,
        null,
        requestId,
        response.headers.get("Retry-After"),
      );
    }
    throw ApiError.invalidResponse(response.status, requestId);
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
    throw apiError;
  }

  if (!isRecord(payload) || !("data" in payload)) {
    throw ApiError.invalidResponse(response.status, requestId);
  }

  return {
    data: payload.data as T,
    page: isPage(payload.page) ? payload.page : null,
    requestId,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPage(value: unknown): value is ApiPage {
  return isRecord(value) && typeof value.hasMore === "boolean";
}

import { ApiError } from "@/api/errors";
import { apiRequest } from "@/api/http";
import { onUpdateRequired } from "@/api/update-required";

function mockFetch(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", ...headers },
    }),
  );
}

async function captureError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) {
      return error;
    }
    throw error;
  }
  throw new Error("A requisição deveria ter falhado.");
}

describe("cliente HTTP", () => {
  it("envia os cabeçalhos do cliente e desembrulha { data }", async () => {
    const fetchSpy = mockFetch(
      200,
      { data: { status: "ok" } },
      { "X-Request-Id": "req-1" },
    );

    const response = await apiRequest<{ status: string }>("/health", {
      accessToken: "tok",
    });

    expect(response).toEqual({
      data: { status: "ok" },
      page: null,
      requestId: "req-1",
    });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:3000/v1/health");
    const headers = new Headers(init?.headers);
    expect(headers.get("X-App-Version")).toEqual(expect.any(String));
    expect(headers.get("X-Client")).toBe("mobile");
    expect(headers.get("Authorization")).toBe("Bearer tok");
  });

  it("devolve a página das listas por cursor", async () => {
    mockFetch(200, {
      data: [{ id: "1" }],
      page: { limit: 20, nextCursor: "abc", hasMore: true },
    });

    const response = await apiRequest<{ id: string }[]>("/me/sessions");

    expect(response.page).toEqual({ limit: 20, nextCursor: "abc", hasMore: true });
  });

  it("envia o corpo como JSON com POST por padrão", async () => {
    const fetchSpy = mockFetch(201, { data: { id: "1" } });

    await apiRequest("/auth/login", { body: { email: "a@b.c" } });

    const init = fetchSpy.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ email: "a@b.c" }));
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
  });

  it("converte 422 em ApiError com erros por campo", async () => {
    mockFetch(422, {
      error: {
        code: "VALIDATION_ERROR",
        message: "Dados inválidos.",
        details: [{ field: "email", rule: "email", message: "E-mail inválido." }],
      },
    });

    const error = await captureError(apiRequest("/auth/login", { body: {} }));

    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.getFieldErrors()).toEqual({ email: ["E-mail inválido."] });
  });

  it("expõe o Retry-After do 429", async () => {
    mockFetch(
      429,
      { error: { code: "RATE_LIMITED", message: "Muitas requisições." } },
      { "Retry-After": "15" },
    );

    const error = await captureError(apiRequest("/auth/login", { body: {} }));

    expect(error.status).toBe(429);
    expect(error.retryAfterSeconds).toBe(15);
  });

  it("emite o evento de atualização obrigatória no 426", async () => {
    const listener = jest.fn();
    const unsubscribe = onUpdateRequired(listener);
    mockFetch(426, {
      error: {
        code: "UPDATE_REQUIRED",
        message: "Atualize o app.",
        details: [{ minVersion: "1.4.0" }],
      },
    });

    const error = await captureError(apiRequest("/config"));
    unsubscribe();

    expect(error.code).toBe("UPDATE_REQUIRED");
    expect(listener).toHaveBeenCalledWith({ minAppVersion: "1.4.0" });
  });

  it("aceita 204 sem corpo", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));

    await expect(
      apiRequest("/me/notifications/1/read", { method: "POST" }),
    ).resolves.toEqual({ data: undefined, page: null, requestId: null });
  });

  it("rejeita resposta de sucesso fora do envelope", async () => {
    mockFetch(200, { status: "ok" });

    const error = await captureError(apiRequest("/health"));

    expect(error.code).toBe("INVALID_API_RESPONSE");
  });

  it("converte falha de rede em NETWORK_ERROR", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new TypeError("Network request failed"));

    const error = await captureError(apiRequest("/health"));

    expect(error.code).toBe("NETWORK_ERROR");
    expect(error.status).toBe(0);
  });
});

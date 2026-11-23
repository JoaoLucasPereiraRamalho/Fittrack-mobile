import { ApiError } from "@/api/errors";
import {
  configGet,
  healthCheck,
  invitesList,
  studentRegistrationRegister,
} from "@/api/generated/fittrack";
import { apiFetch } from "@/api/http";
import { startSession } from "@/api/session";
import { onUpdateRequired } from "@/api/update-required";
import { reportError } from "@/lib/error-tracking";

jest.mock("@/lib/error-tracking", () => ({ reportError: jest.fn() }));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

beforeEach(() => {
  jest.mocked(reportError).mockClear();
});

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

    await startSession(
      { accessToken: "tok", refreshToken: "rt" },
      { id: "u", name: null, role: "STUDENT" },
    );
    const response = await apiFetch<{ data: { status: string } }>("/health");

    expect(response).toEqual({ data: { status: "ok" } });
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("http://localhost:3000/v1/health");
    const headers = new Headers(init?.headers);
    expect(headers.get("X-App-Version")).toEqual(expect.any(String));
    expect(headers.get("X-Platform")).toMatch(/^(ANDROID|IOS)$/);
    expect(headers.get("X-Client")).toBe("mobile");
    expect(headers.get("Authorization")).toBe("Bearer tok");
    expect(headers.get("X-Request-Id")).toMatch(UUID);
  });

  it("envia um X-Request-Id novo em cada chamada", async () => {
    const fetchSpy = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response(JSON.stringify({ data: {} })));

    await apiFetch("/health");
    await apiFetch("/health");

    const ids = fetchSpy.mock.calls.map(([, init]) =>
      new Headers(init?.headers).get("X-Request-Id"),
    );
    expect(ids[0]).toMatch(UUID);
    expect(ids[1]).toMatch(UUID);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it("reporta 5xx ao serviço de erros com o requestId da resposta", async () => {
    mockFetch(
      500,
      {
        error: { code: "INTERNAL_ERROR", message: "Erro interno.", traceId: "req-500" },
      },
      { "X-Request-Id": "req-500" },
    );

    const error = await captureError(apiFetch("/me"));

    expect(error.traceId).toBe("req-500");
    expect(reportError).toHaveBeenCalledWith(error, {
      requestId: "req-500",
      status: 500,
      code: "INTERNAL_ERROR",
    });
  });

  it("não reporta erro esperado (4xx) nem falta de rede", async () => {
    mockFetch(404, { error: { code: "NOT_FOUND", message: "Não encontrado." } });
    await captureError(apiFetch("/me"));
    jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new TypeError("Network request failed"));
    await captureError(apiFetch("/me"));

    expect(reportError).not.toHaveBeenCalled();
  });

  it("chama /config pelo cliente gerado, com tipos", async () => {
    const fetchSpy = mockFetch(200, {
      data: {
        weeklyGoalDays: 3,
        validDayMinCompletedSetsPercent: 60,
        validDayMinDurationMinutes: 20,
        sessionEditWindowHours: 48,
        inviteExpiresInDays: 7,
        minAppVersion: "0.1.0",
      },
    });

    const { data } = await configGet();

    expect(data.minAppVersion).toBe("0.1.0");
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("http://localhost:3000/v1/config");
    expect(
      new Headers(fetchSpy.mock.calls[0]?.[1]?.headers).get("X-App-Version"),
    ).toEqual(expect.any(String));
  });

  it("devolve a página das listas por cursor", async () => {
    mockFetch(200, {
      data: [],
      page: { limit: 20, nextCursor: "abc", hasMore: true },
    });

    const response = await invitesList({ limit: 20 });

    expect(response.page).toEqual({ limit: 20, nextCursor: "abc", hasMore: true });
  });

  it("envia o corpo do cliente gerado como JSON", async () => {
    const fetchSpy = mockFetch(201, { data: { userId: "u1" } });

    await studentRegistrationRegister({
      name: "Ana",
      email: "a@b.c",
      password: "senha1234",
      timezone: "America/Sao_Paulo",
      acceptedTerms: true,
    });

    const init = fetchSpy.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.body).toContain('"email":"a@b.c"');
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

    const error = await captureError(
      apiFetch("/auth/login", { method: "POST", body: "{}" }),
    );

    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.getFieldErrors()).toEqual({ email: ["E-mail inválido."] });
  });

  it("expõe o Retry-After do 429", async () => {
    mockFetch(
      429,
      { error: { code: "RATE_LIMITED", message: "Muitas requisições." } },
      { "Retry-After": "15" },
    );

    const error = await captureError(
      apiFetch("/auth/login", { method: "POST", body: "{}" }),
    );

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
        details: [{ minVersion: "1.4.0", updateUrl: "https://loja.teste/fittrack" }],
      },
    });

    const error = await captureError(configGet());
    unsubscribe();

    expect(error.code).toBe("UPDATE_REQUIRED");
    expect(listener).toHaveBeenCalledWith({
      minAppVersion: "1.4.0",
      updateUrl: "https://loja.teste/fittrack",
    });
  });

  it("aceita 204 sem corpo", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));

    await expect(
      apiFetch("/me/notifications/1/read", { method: "POST" }),
    ).resolves.toBeUndefined();
  });

  it("rejeita resposta de sucesso fora do envelope", async () => {
    mockFetch(200, { status: "ok" });

    const error = await captureError(healthCheck());

    expect(error.code).toBe("INVALID_API_RESPONSE");
    expect(reportError).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ code: "INVALID_API_RESPONSE" }),
    );
  });

  it("converte falha de rede em NETWORK_ERROR", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new TypeError("Network request failed"));

    const error = await captureError(healthCheck());

    expect(error.code).toBe("NETWORK_ERROR");
    expect(error.status).toBe(0);
    const sent = new Headers(jest.mocked(globalThis.fetch).mock.calls[0]?.[1]?.headers);
    expect(error.requestId).toBe(sent.get("X-Request-Id"));
  });
});

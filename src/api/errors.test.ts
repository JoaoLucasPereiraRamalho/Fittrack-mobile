import { ApiError } from "@/api/errors";

describe("ApiError", () => {
  it("lê o formato de erro da API", () => {
    const error = ApiError.fromResponse(
      409,
      { error: { code: "CONFLICT", message: "Conflito.", traceId: "trace-1" } },
      "req-1",
    );

    expect(error).toMatchObject({
      status: 409,
      code: "CONFLICT",
      message: "Conflito.",
      traceId: "trace-1",
      requestId: "req-1",
    });
  });

  it("agrupa os erros por campo do 422", () => {
    const error = ApiError.fromResponse(422, {
      error: {
        code: "VALIDATION_ERROR",
        message: "Dados inválidos.",
        details: [
          { field: "sets[0].reps", rule: "max", message: "Deve ser no máximo 100." },
          { field: "sets[0].reps", rule: "int", message: "Deve ser inteiro." },
          { field: "email", rule: "email", message: "E-mail inválido." },
        ],
      },
    });

    expect(error.getFieldErrors()).toEqual({
      "sets[0].reps": ["Deve ser no máximo 100.", "Deve ser inteiro."],
      email: ["E-mail inválido."],
    });
  });

  it("não devolve erros por campo fora do 422", () => {
    const error = ApiError.fromResponse(400, {
      error: {
        code: "BAD_REQUEST",
        message: "x",
        details: [{ field: "a", message: "b" }],
      },
    });

    expect(error.getFieldErrors()).toEqual({});
  });

  it("usa código genérico quando o corpo não segue o formato", () => {
    const error = ApiError.fromResponse(500, "<html>", "req-2");

    expect(error.code).toBe("UNKNOWN_API_ERROR");
    expect(error.traceId).toBe("req-2");
  });

  it("lê Retry-After em segundos", () => {
    expect(ApiError.fromResponse(429, null, null, "30").retryAfterSeconds).toBe(30);
    expect(ApiError.fromResponse(429, null, null, "abc").retryAfterSeconds).toBeNull();
  });
});

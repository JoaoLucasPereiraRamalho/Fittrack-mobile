import type { ErrorEvent } from "@sentry/react-native";
import { scrubBreadcrumb, scrubEvent, scrubUrl } from "./scrub-event";

const event = (overrides: Partial<ErrorEvent>): ErrorEvent => ({
  type: undefined,
  ...overrides,
});

describe("scrubEvent", () => {
  it("mantém só o id do usuário e tira cabeçalhos e corpo da requisição", () => {
    const scrubbed = scrubEvent(
      event({
        user: { id: "u-1", email: "ana@example.com", ip_address: "10.0.0.1" },
        request: {
          method: "POST",
          url: "http://10.0.2.2:3000/v1/auth/login?email=ana@example.com",
          headers: { Authorization: "Bearer tok" },
          data: { password: "segredo123" },
        },
      }),
    );

    expect(scrubbed.user).toEqual({ id: "u-1" });
    expect(scrubbed.request).toEqual({
      method: "POST",
      url: "http://10.0.2.2:3000/v1/auth/login",
    });
  });

  it("redige campos sensíveis e e-mails em extra, contexts e textos", () => {
    const scrubbed = scrubEvent(
      event({
        message: "falhou para ana@example.com",
        exception: {
          values: [{ type: "ApiError", value: "e-mail bia@example.com já existe" }],
        },
        extra: { form: { email: "ana@example.com", reps: 10, refreshToken: "r" } },
        contexts: { medidas: { weightKg: 80 } },
      }),
    );

    expect(scrubbed.message).toBe("falhou para [REDACTED]");
    expect(scrubbed.exception?.values?.[0]?.value).toBe("e-mail [REDACTED] já existe");
    expect(scrubbed.extra).toEqual({
      form: { email: "[REDACTED]", reps: 10, refreshToken: "[REDACTED]" },
    });
    expect(scrubbed.contexts).toEqual({ medidas: { weightKg: "[REDACTED]" } });
  });

  it("marca com o requestId o erro da API que escapou sem tratamento", () => {
    const apiError = Object.assign(new Error("Erro interno."), { requestId: "req-42" });

    const scrubbed = scrubEvent(event({ tags: { client: "mobile" } }), {
      originalException: apiError,
    });

    expect(scrubbed.tags).toEqual({ client: "mobile", requestId: "req-42" });
  });
});

describe("scrubBreadcrumb", () => {
  it("tira query e token do convite das URLs de fetch e de navegação", () => {
    expect(
      scrubBreadcrumb({
        category: "fetch",
        data: {
          url: "http://10.0.2.2:3000/v1/invites/resolve?token=abc",
          status_code: 200,
        },
      }),
    ).toEqual({
      category: "fetch",
      message: undefined,
      data: { url: "http://10.0.2.2:3000/v1/invites/resolve", status_code: 200 },
    });
    expect(
      scrubBreadcrumb({
        category: "navigation",
        data: { from: "/inicio", to: "fittrack://convite/tok-123" },
      }).data,
    ).toEqual({ from: "/inicio", to: "fittrack://convite/:token" });
  });
});

describe("scrubUrl", () => {
  it("remove query, fragmento e token do convite", () => {
    expect(scrubUrl("/convite/abc123?x=1#y")).toBe("/convite/:token");
    expect(scrubUrl("https://api.fittrack.app/v1/me")).toBe(
      "https://api.fittrack.app/v1/me",
    );
  });
});

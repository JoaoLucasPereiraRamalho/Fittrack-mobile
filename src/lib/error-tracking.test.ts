import * as Sentry from "@sentry/react-native";

type Tracking = typeof import("./error-tracking");

// O módulo guarda se o SDK foi iniciado; cada teste carrega uma cópia nova.
function loadTracking(): Tracking {
  let tracking: Tracking | undefined;
  jest.isolateModules(() => {
    tracking = jest.requireActual<Tracking>("./error-tracking");
  });
  if (!tracking) throw new Error("módulo não carregou");
  return tracking;
}

const scope = (Sentry as unknown as { __scope: { setTag: jest.Mock } }).__scope;

beforeEach(() => {
  jest.mocked(Sentry.init).mockClear();
  jest.mocked(Sentry.captureException).mockClear();
  scope.setTag.mockClear();
});

describe("rastreamento de erros", () => {
  it("sem DSN não inicia o SDK nem envia nada", () => {
    const tracking = loadTracking();

    tracking.initErrorTracking({ dsn: undefined, environment: "development" });
    tracking.reportError(new Error("x"), { requestId: "req-1" });

    expect(Sentry.init).not.toHaveBeenCalled();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it("inicia sem dados pessoais, captura de tela ou rastreamento de desempenho", () => {
    const tracking = loadTracking();

    tracking.initErrorTracking({
      dsn: "https://public@o1.ingest.sentry.io/2",
      environment: "staging",
    });

    expect(Sentry.init).toHaveBeenCalledTimes(1);
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: "https://public@o1.ingest.sentry.io/2",
        environment: "staging",
        sendDefaultPii: false,
        attachScreenshot: false,
        attachViewHierarchy: false,
        enableCaptureFailedRequests: false,
        tracesSampleRate: 0,
        beforeSend: expect.any(Function),
        beforeBreadcrumb: expect.any(Function),
      }),
    );
  });

  it("reporta com as tags requestId, status e código", () => {
    const tracking = loadTracking();
    tracking.initErrorTracking({
      dsn: "https://public@o1.ingest.sentry.io/2",
      environment: "test",
    });
    const error = new Error("Erro interno.");

    tracking.reportError(error, {
      requestId: "req-500",
      status: 500,
      code: "INTERNAL_ERROR",
    });

    expect(scope.setTag).toHaveBeenCalledWith("requestId", "req-500");
    expect(scope.setTag).toHaveBeenCalledWith("http.status", "500");
    expect(scope.setTag).toHaveBeenCalledWith("api.code", "INTERNAL_ERROR");
    expect(Sentry.captureException).toHaveBeenCalledWith(error);
  });
});

import * as Sentry from "@sentry/react-native";
import type { ComponentType } from "react";
import { scrubBreadcrumb, scrubEvent } from "./scrub-event";

export interface ErrorTrackingOptions {
  dsn: string | undefined;
  environment: string;
}

export interface ErrorReportContext {
  requestId?: string | null;
  status?: number;
  code?: string;
}

let enabled = false;

/**
 * Inicia o Sentry sem coleta de dados pessoais, sem captura de tela e sem rastreamento de
 * desempenho. Sem DSN, nada é enviado e reportError não faz nada.
 */
export function initErrorTracking({ dsn, environment }: ErrorTrackingOptions): void {
  if (!dsn || enabled) return;
  Sentry.init({
    dsn,
    environment,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    reportAccessibilityIdentifier: false,
    // As falhas da API são reportadas por reportError, com o requestId e sem o corpo.
    enableCaptureFailedRequests: false,
    tracesSampleRate: 0,
    initialScope: { tags: { client: "mobile" } },
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
  enabled = true;
}

export function reportError(error: unknown, context: ErrorReportContext = {}): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    if (context.requestId) scope.setTag("requestId", context.requestId);
    if (context.status !== undefined)
      scope.setTag("http.status", String(context.status));
    if (context.code) scope.setTag("api.code", context.code);
    Sentry.captureException(error);
  });
}

/** Envolve a raiz do app para capturar erros de renderização e toques. */
export function wrapRoot<P extends Record<string, unknown>>(
  Root: ComponentType<P>,
): ComponentType<P> {
  return Sentry.wrap(Root);
}

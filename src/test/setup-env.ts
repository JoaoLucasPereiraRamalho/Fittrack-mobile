process.env.EXPO_PUBLIC_API_URL = "http://localhost:3000/v1";
process.env.EXPO_PUBLIC_DEV_BYPASS_AUTH = "true";
// Vazio de propósito: teste nunca envia evento ao Sentry, mesmo com DSN no .env.
process.env.EXPO_PUBLIC_SENTRY_DSN = "";
process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT = "";

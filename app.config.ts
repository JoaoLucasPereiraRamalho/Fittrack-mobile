import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "FitTrack",
  slug: "fittrack-mobile",
  scheme: "fittrack",
  version: "1.0.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  // Identificadores das lojas: trocar depois da primeira distribuição vira outro app no aparelho.
  ios: {
    bundleIdentifier: "app.fittrackpro.mobile",
    supportsTablet: false,
  },
  android: {
    package: "app.fittrackpro.mobile",
    // O seletor de imagens só escolhe e tira fotos; vídeo com áudio não é usado.
    blockedPermissions: ["android.permission.RECORD_AUDIO"],
  },
  // TODO(design): ícone, ícone adaptativo e splash com a identidade do produto.
  plugins: [
    "expo-router",
    "expo-status-bar",
    "expo-sqlite",
    "expo-secure-store",
    "expo-localization",
    "expo-image",
    "expo-video",
    "expo-notifications",
    [
      "expo-image-picker",
      {
        photosPermission:
          "O FitTrack usa suas fotos para você enviar imagens ao seu treinador.",
        cameraPermission:
          "O FitTrack usa a câmera para você fotografar e enviar ao seu treinador.",
        // Só no iOS: a câmera do sistema exige a descrição para gravar vídeo. No Android a gravação é
        // do app de câmera, e o RECORD_AUDIO do próprio app continua bloqueado.
        microphonePermission:
          "O FitTrack usa o microfone ao gravar o vídeo do exercício para o seu treinador.",
      },
    ],
    // Envio de source maps desligado até o projeto do Sentry existir; o build não depende de token.
    ["@sentry/react-native", { disableAutoUpload: true }],
  ],
  experiments: {
    typedRoutes: true,
  },
  // Build no EAS: o id do projeto vem da mesma variável que o app usa para a push.
  ...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID && {
    extra: { eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID } },
  }),
};

export default config;

import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "FitTrack",
  slug: "fittrack-mobile",
  scheme: "fittrack",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  ios: {
    // TODO: definir o identificador definitivo antes da distribuição (FT-58).
    bundleIdentifier: "com.example.fittrack",
    supportsTablet: false,
  },
  android: {
    // TODO: definir o pacote definitivo antes da distribuição (FT-58).
    package: "com.example.fittrack",
  },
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
      },
    ],
    // Envio de source maps desligado até o projeto do Sentry existir; o build não depende de token.
    ["@sentry/react-native", { disableAutoUpload: true }],
  ],
  experiments: {
    typedRoutes: true,
  },
};

export default config;

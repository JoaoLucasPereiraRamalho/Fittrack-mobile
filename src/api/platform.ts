import { Platform } from "react-native";

/** Valor do cabeçalho `X-Platform`: a API escolhe a versão mínima por plataforma. */
export const platformHeader = (): "ANDROID" | "IOS" =>
  Platform.OS === "ios" ? "IOS" : "ANDROID";

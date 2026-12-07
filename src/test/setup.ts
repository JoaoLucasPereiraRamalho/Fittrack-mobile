jest.mock("@react-native-community/netinfo", () =>
  jest.requireActual("@react-native-community/netinfo/jest/netinfo-mock.js"),
);

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
});

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageTag: "pt-BR", languageCode: "pt" }],
  getCalendars: () => [{ timeZone: "America/Sao_Paulo" }],
}));

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: async () => {
    const { NodeSqliteDatabase } = jest.requireActual("./node-sqlite-database");
    return new NodeSqliteDatabase();
  },
}));

jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);

jest.mock("@sentry/react-native", () => {
  const scope = { setTag: jest.fn(), setUser: jest.fn() };
  return {
    init: jest.fn(),
    wrap: (component: unknown) => component,
    withScope: jest.fn((callback: (value: typeof scope) => void) => callback(scope)),
    captureException: jest.fn(),
    __scope: scope,
  };
});

jest.mock("expo-video", () => {
  const { createElement } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  return {
    useVideoPlayer: jest.fn(() => ({})),
    VideoView: (props: Record<string, unknown>) =>
      createElement(View, { ...props, testID: "video-view" }),
  };
});

jest.mock("expo-image", () => {
  const { createElement } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  const Image = (props: Record<string, unknown>) => createElement(View, props);
  Image.prefetch = jest.fn(async () => true);
  Image.clearDiskCache = jest.fn(async () => true);
  return { Image };
});

jest.mock("expo-keep-awake", () => ({ useKeepAwake: jest.fn() }));

jest.mock("expo-notifications", () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  getPermissionsAsync: jest.fn(async () => ({
    status: "undetermined",
    canAskAgain: true,
  })),
  requestPermissionsAsync: jest.fn(async () => ({
    status: "granted",
    canAskAgain: true,
  })),
  getExpoPushTokenAsync: jest.fn(async () => ({
    type: "expo",
    data: "ExponentPushToken[teste]",
  })),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
}));

jest.mock("expo-file-system/legacy", () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
  EncodingType: { UTF8: "utf8", Base64: "base64" },
  cacheDirectory: "file:///cache/",
  readAsStringAsync: jest.fn(async () => "AAAA"),
  writeAsStringAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
  getInfoAsync: jest.fn(async () => ({ exists: true, size: 1024 })),
  createUploadTask: jest.fn(
    (
      _url: string,
      _uri: string,
      _options: unknown,
      onProgress?: (data: unknown) => void,
    ) => ({
      uploadAsync: jest.fn(async () => {
        onProgress?.({ totalBytesSent: 100, totalBytesExpectedToSend: 100 });
        return { status: 200, headers: {}, body: "" };
      }),
      cancelAsync: jest.fn(async () => undefined),
    }),
  ),
}));

jest.mock("expo-image-picker", () => ({
  UIImagePickerControllerQualityType: { High: 0, Medium: 1, Low: 2, IFrame1280x720: 4 },
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  requestCameraPermissionsAsync: jest.fn(async () => ({
    granted: true,
    status: "granted",
  })),
}));

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

/**
 * WebSocket que nunca conecta: sem isso, um teste que abre o chat tenta a API de verdade em
 * EXPO_PUBLIC_API_URL e, se houver uma API local rodando, o token falso fecha com 4401 e
 * encerra a sessão no meio do teste.
 */
class DisconnectedWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly readyState = DisconnectedWebSocket.CONNECTING;
  addEventListener(): void {}
  removeEventListener(): void {}
  send(): void {}
  close(): void {}
}
Object.defineProperty(globalThis, "WebSocket", {
  configurable: true,
  writable: true,
  value: DisconnectedWebSocket,
});

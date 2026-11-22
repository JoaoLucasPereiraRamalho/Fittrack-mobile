const expoPreset = require("jest-expo/jest-preset");

/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  // uuid é distribuído só como ESM e precisa ser transformado pelo Babel.
  transformIgnorePatterns: expoPreset.transformIgnorePatterns.map((pattern) =>
    pattern.startsWith("/node_modules/(?!(")
      ? pattern.replace("(?!(", "(?!(uuid|")
      : pattern,
  ),
  testPathIgnorePatterns: ["/node_modules/", "/.expo/"],
  setupFiles: ["<rootDir>/src/test/setup-env.ts", "<rootDir>/src/test/setup.ts"],
  // As telas sobem o app inteiro (rotas, SQLite em memória, motor de sincronização); com a suíte
  // em paralelo, 5 s por teste não bastam numa máquina carregada.
  testTimeout: 15_000,
  clearMocks: true,
  restoreMocks: true,
};

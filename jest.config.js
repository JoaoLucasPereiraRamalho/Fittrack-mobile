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
  clearMocks: true,
  restoreMocks: true,
};

const shared = require("./jest.config");

module.exports = {
  ...shared,
  setupFilesAfterEnv: [],
  testMatch: [
    "**/__tests__/services/bookmark.summary-prompt.test.ts",
    "**/__tests__/services/extraction-providers.test.ts",
    "**/__tests__/services/youtube.service.test.ts",
    "**/__tests__/services/bookmark.processor.service.test.ts",
  ],
};

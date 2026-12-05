jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// The native expo/fetch implementation requires a running Expo module.
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

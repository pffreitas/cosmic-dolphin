jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// The native expo/fetch implementation requires a running Expo module.
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

// Reanimated's native worklet runtime is unavailable in Jest; the shipped mocks keep animation APIs inert.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

// The first render in a file also compiles the app. On a cold CI machine that alone can take a second, the default limit.
require("@testing-library/react-native").configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(20000);

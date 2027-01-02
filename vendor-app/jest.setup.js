/* eslint-env jest */
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest'));
jest.mock('react-native-image-picker', () => {
  let n = 0;
  const pick = jest.fn(async () => ({ assets: [{ uri: `file:///photo${++n}.jpg` }] }));
  return { launchCamera: pick, launchImageLibrary: pick };
});
// The fake server of the tests, see test-utils/server.ts.
jest.mock('./src/upload', () => ({ upload: jest.fn() }));

module.exports = {
  preset: '@react-native/jest-preset',
  // backend/ and admin/ are separate projects.
  testPathIgnorePatterns: ['/node_modules/', 'fakeServer', '<rootDir>/(backend|admin)/'],
  modulePathIgnorePatterns: ['<rootDir>/(backend|admin)/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-async-storage|@react-navigation|react-native-.*)/)',
  ],
};

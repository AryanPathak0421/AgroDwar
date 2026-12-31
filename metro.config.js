const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  resolver: {
    // backend/ and admin/ are separate projects; their files are not part of the app.
    blockList: new RegExp(`^${path.join(__dirname, '/').replace(/[\\/.*+?^${}()|[\]]/g, '\\$&')}(backend|admin)[\\\\/]`),
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);

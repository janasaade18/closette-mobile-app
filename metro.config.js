const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Expo Router's native context still lists .web route files. Skip them on the
// phone so brand and admin screens are not bundled into the native app.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform !== 'web' && /\.web\.[tj]sx?$/.test(moduleName)) {
    return { type: 'empty' };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;

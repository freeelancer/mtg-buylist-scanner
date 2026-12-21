/** Changes that do not affect the native app, so they never need a new APK. */
/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  sourceSkips: ['ExpoConfigVersions', 'PackageJsonAndroidAndIosScriptsIfNotContainRun', 'PackageJsonScriptsAll', 'GitIgnore'],
};

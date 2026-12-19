// CommonJS because the React Native CLI / Expo autolinking load this file with require().
// react-native-webview has no tvOS support, so leave it out of Apple TV builds (EXPO_TV=1).
// The app never renders the WebView on Apple TV; it hands YouTube VODs to the YouTube app instead.
const isTV = process.env.EXPO_TV === '1';

module.exports = {
  dependencies: isTV ? { 'react-native-webview': { platforms: { ios: null } } } : {},
};

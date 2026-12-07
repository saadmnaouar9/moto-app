/* Minimal Reanimated stand-in for unit tests: renders plain RN views, no animation. */
const React = require('react');
const RN = require('react-native');

const chain = () => {
  const o = new Proxy(function () {}, { get: (_t, p) => (p === 'build' ? () => undefined : () => o), apply: () => o });
  return o;
};
const Animated = {
  View: RN.View,
  Text: RN.Text,
  ScrollView: RN.ScrollView,
  createAnimatedComponent: (C) => C,
};
const passthrough = (v) => v;
module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  useSharedValue: (v) => { const o = { value: v, get: () => o.value, set: (n) => { o.value = n; } }; return o; },
  useAnimatedStyle: (fn) => fn(),
  useAnimatedProps: (fn) => fn(),
  withTiming: passthrough,
  withSpring: passthrough,
  withRepeat: passthrough,
  withDelay: (_d, v) => v,
  Easing: new Proxy({}, { get: () => () => undefined }),
  FadeIn: chain(), FadeOut: chain(), FadeInDown: chain(), FadeInUp: chain(), FadeOutUp: chain(),
  SlideInDown: chain(), SlideOutDown: chain(), ZoomIn: chain(),
};

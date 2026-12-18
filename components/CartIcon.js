import React, { useSyncExternalStore } from 'react';
import { Platform, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function CartIcon({ size, ...props }) {
  const hydrated = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  // The shared font can already be cached on the client when the static
  // capture used an empty fallback. Reserve identical markup until hydration.
  if (Platform.OS === 'web' && !hydrated) {
    return <View aria-hidden style={{ width: size, height: size }} />;
  }

  return <Ionicons {...props} size={size} accessible={false} aria-hidden />;
}

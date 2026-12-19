import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { normalizeMerchantLogo } from '../services/merchantBrand';

function LogoImage({ uri, size, category }) {
  const [failed, setFailed] = useState(false);
  const inset = Math.max(4, Math.round(size * 0.10));
  const icon = category === 'african-grocery' ? 'basket-outline'
    : category === 'african-salon' ? 'cut-outline'
    : category === 'african-business' ? 'storefront-outline'
    : 'restaurant-outline';

  if (!uri || failed) return <Ionicons name={icon} size={Math.round(size * 0.39)} color="#48604D" />;

  return (
    <Image
      source={{ uri }}
      style={{ width: size - 2 * inset, height: size - 2 * inset }}
      contentFit="contain"
      contentPosition="center"
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
    />
  );
}

// The adjacent visible restaurant name already labels this decorative badge.
export default function MerchantLogo({ uri, size = 48, category, testID }) {
  const safeUri = normalizeMerchantLogo(uri);
  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mark, { width: size, height: size, borderRadius: Math.round(size * 0.23) }]}
    >
      <LogoImage key={safeUri} uri={safeUri} size={size} category={category} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
    backgroundColor: '#FFFDF9',
    borderColor: '#E7DDC5',
    borderWidth: 1,
  },
});

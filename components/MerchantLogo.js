import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { normalizeMerchantLogo } from '../services/merchantBrand';
import ownMedia from '../services/ownMedia.cjs';

function LogoImage({ source, size, category }) {
  const [failed, setFailed] = useState(false);
  const inset = Math.max(4, Math.round(size * 0.10));
  const icon = category === 'african-grocery' ? 'basket-outline'
    : category === 'african-salon' ? 'cut-outline'
    : category === 'african-business' ? 'storefront-outline'
    : 'restaurant-outline';

  if (!source || failed) return <Ionicons name={icon} size={Math.round(size * 0.39)} color="#48604D" />;

  return (
    <Image
      source={source}
      style={{ width: size - 2 * inset, height: size - 2 * inset }}
      contentFit="contain"
      contentPosition="center"
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
    />
  );
}

// The adjacent visible restaurant name already labels this decorative badge.
export default function MerchantLogo({ uri, source, size = 48, category, testID }) {
  const safeUri = normalizeMerchantLogo(source && typeof source === 'object' ? source.uri : uri);
  const selected = ownMedia.isBundledMerchantLogo(source) ? source : (safeUri ? { uri: safeUri } : null);
  const key = typeof selected === 'number' ? String(selected) : String(selected?.uri || 'none');
  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mark, { width: size, height: size, borderRadius: Math.round(size * 0.23) }]}
    >
      <LogoImage key={key} source={selected} size={size} category={category} />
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
